import { type RequestHandler, Router } from 'express';
import { isListKey, type EntryMutationResult, type ListKey } from '../database/lists.ts';
import { formatNameList } from '../domain/export.ts';
import { confirmationMatches, validateDescription, validateEntry } from '../domain/validation.ts';
import { type Dependencies, LIST_METADATA, parseId, renderTab, tabUrl } from './render.ts';

const FAILURE_MESSAGES: Partial<Record<EntryMutationResult, string>> = {
  closed: 'Registrations are closed.',
  'not-found': 'This entry no longer exists. It may have been removed by someone else.',
  mismatch: 'The entry was changed in the meantime. Please try again.',
};

export const requireAdmin =
  (
    dependencies: Dependencies,
    tabOf: (parameters: Record<string, string>) => ListKey | 'board-games',
  ): RequestHandler =>
  async (request, response, next) => {
    if (response.locals.isAdmin) return next();
    await renderTab(response, dependencies, tabOf(request.params as Record<string, string>), {
      status: 403,
      message: 'This action requires admin mode.',
    });
  };

export function listRoutes(dependencies: Dependencies): Router {
  const router = Router();

  // Resolves :list for every route below; unknown lists fall through to the 404 handler.
  router.param('list', (_request, response, next, value) => {
    if (!isListKey(value)) return next('route');
    response.locals.listKey = value;
    next();
  });
  const keyOf = (response: { locals: Record<string, unknown> }) => response.locals.listKey as ListKey;
  const admin = requireAdmin(dependencies, (parameters) =>
    isListKey(parameters.list) ? parameters.list : 'board-games',
  );

  router.get('/:list', (_request, response) => renderTab(response, dependencies, keyOf(response)));

  router.get('/:list/export', async (_request, response) => {
    const key = keyOf(response);
    const list = await dependencies.lists.get(key);
    response
      .type('text/plain; charset=utf-8')
      .attachment(LIST_METADATA[key].exportFile)
      .set('Cache-Control', 'no-store')
      .send(formatNameList(list.entries.map((entry) => entry.name)));
  });

  router.post('/:list/entries', async (request, response) => {
    const key = keyOf(response);
    const formId = 'add-entry';
    const input = validateEntry(request.body);
    if (!input.ok) return renderTab(response, dependencies, key, { status: 400, form: { id: formId, ...input } });

    const result = await dependencies.lists.addEntry(key, input.value.name);
    if (result === 'duplicate') {
      return renderTab(response, dependencies, key, {
        status: 409,
        form: { id: formId, values: input.values, errors: { name: 'This name is already registered.' } },
      });
    }
    if (result !== 'ok') {
      return renderTab(response, dependencies, key, { status: 409, message: FAILURE_MESSAGES[result] });
    }
    response.redirect(303, tabUrl(response.locals.base, key));
  });

  router.post('/:list/entries/:entryId/edit', async (request, response, next) => {
    const key = keyOf(response);
    const entryId = parseId(request.params.entryId);
    if (entryId === undefined) return next();
    const formId = `edit-entry-${entryId}`;
    const input = validateEntry(request.body);
    if (!input.ok) return renderTab(response, dependencies, key, { status: 400, form: { id: formId, ...input } });

    const result = await dependencies.lists.updateEntry(key, entryId, input.value.name);
    if (result === 'duplicate') {
      return renderTab(response, dependencies, key, {
        status: 409,
        form: { id: formId, values: input.values, errors: { name: 'This name is already registered.' } },
      });
    }
    if (result !== 'ok') {
      return renderTab(response, dependencies, key, { status: 409, message: FAILURE_MESSAGES[result] });
    }
    response.redirect(303, tabUrl(response.locals.base, key));
  });

  router.post('/:list/entries/:entryId/delete', async (request, response, next) => {
    const key = keyOf(response);
    const entryId = parseId(request.params.entryId);
    if (entryId === undefined) return next();
    const entry = await dependencies.lists.getEntry(key, entryId);
    if (!entry) {
      return renderTab(response, dependencies, key, { status: 404, message: FAILURE_MESSAGES['not-found'] });
    }

    if (!confirmationMatches(request.body?.confirmation, entry.name)) {
      return renderTab(response, dependencies, key, {
        status: 400,
        form: {
          id: `delete-entry-${entryId}`,
          values: {},
          errors: { confirmation: `Type "${entry.name}" exactly to confirm.` },
        },
      });
    }
    const result = await dependencies.lists.deleteEntryConfirmed(key, entryId, entry.name);
    if (result !== 'ok') {
      return renderTab(response, dependencies, key, { status: 409, message: FAILURE_MESSAGES[result] });
    }
    response.redirect(303, tabUrl(response.locals.base, key));
  });

  router.post('/:list/description', admin, async (request, response) => {
    const key = keyOf(response);
    const input = validateDescription(request.body);
    if (!input.ok) {
      return renderTab(response, dependencies, key, { status: 400, form: { id: 'description', ...input } });
    }
    await dependencies.lists.setDescription(key, input.value.description);
    response.redirect(303, tabUrl(response.locals.base, key));
  });

  router.post('/:list/registrations', admin, async (request, response) => {
    const key = keyOf(response);
    await dependencies.lists.setRegistrationsOpen(key, request.body?.open === 'true');
    response.redirect(303, tabUrl(response.locals.base, key));
  });

  return router;
}
