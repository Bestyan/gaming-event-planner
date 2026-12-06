import { Router } from 'express';
import { confirmationMatches, validateRegistration, validateRound } from '../domain/validation.ts';
import { type Dependencies, parseId, renderTab, tabUrl } from './render.ts';

const ROUND_GONE = 'This round no longer exists. It may have been deleted by someone else.';
const REGISTRATION_GONE = 'This sign-up no longer exists. It may have been removed by someone else.';
const DUPLICATE_ROUND = 'A round with this name already exists.';
const DUPLICATE_NAME = 'This name is already signed up for this round.';

export function boardGameRoutes(dependencies: Dependencies): Router {
  const router = Router();
  const render = (
    response: Parameters<typeof renderTab>[0],
    options: Parameters<typeof renderTab>[3],
  ) => renderTab(response, dependencies, 'board-games', options);
  const roundUrl = (base: string, roundId: number) => tabUrl(base, 'board-games', `round-${roundId}`);

  router.get('/', (_request, response) => renderTab(response, dependencies, 'board-games'));

  router.post('/rounds', async (request, response) => {
    const formId = 'create-round';
    const input = validateRound(request.body);
    if (!input.ok) return render(response, { status: 400, form: { id: formId, ...input } });

    const { result, id } = await dependencies.rounds.create(input.value);
    if (result === 'duplicate') {
      return render(response, {
        status: 409,
        form: { id: formId, values: input.values, errors: { name: DUPLICATE_ROUND } },
      });
    }
    response.redirect(303, roundUrl(response.locals.base, id!));
  });

  router.post('/rounds/:roundId/edit', async (request, response, next) => {
    const roundId = parseId(request.params.roundId);
    if (roundId === undefined) return next();
    const formId = `edit-round-${roundId}`;
    const input = validateRound(request.body);
    if (!input.ok) return render(response, { status: 400, form: { id: formId, ...input } });

    const result = await dependencies.rounds.update(roundId, input.value);
    if (result === 'not-found') return render(response, { status: 404, message: ROUND_GONE });
    if (result === 'duplicate') {
      return render(response, {
        status: 409,
        form: { id: formId, values: input.values, errors: { name: DUPLICATE_ROUND } },
      });
    }
    response.redirect(303, roundUrl(response.locals.base, roundId));
  });

  router.post('/rounds/:roundId/delete', async (request, response, next) => {
    const roundId = parseId(request.params.roundId);
    if (roundId === undefined) return next();
    const round = await dependencies.rounds.get(roundId);
    if (!round) return render(response, { status: 404, message: ROUND_GONE });

    if (!confirmationMatches(request.body?.confirmation, round.name)) {
      return render(response, {
        status: 400,
        form: {
          id: `delete-round-${roundId}`,
          values: {},
          errors: { confirmation: `Type "${round.name}" exactly to confirm.` },
        },
      });
    }
    if (!(await dependencies.rounds.deleteConfirmed(roundId, round.name))) {
      return render(response, { status: 409, message: 'The round was changed in the meantime. Please try again.' });
    }
    response.redirect(303, tabUrl(response.locals.base, 'board-games'));
  });

  router.post('/rounds/:roundId/registrations', async (request, response, next) => {
    const roundId = parseId(request.params.roundId);
    if (roundId === undefined) return next();
    const formId = `register-${roundId}`;
    const input = validateRegistration(request.body);
    if (!input.ok) return render(response, { status: 400, form: { id: formId, ...input } });

    const result = await dependencies.rounds.addRegistration(roundId, input.value);
    if (result === 'not-found') return render(response, { status: 404, message: ROUND_GONE });
    if (result === 'duplicate') {
      return render(response, {
        status: 409,
        form: { id: formId, values: input.values, errors: { name: DUPLICATE_NAME } },
      });
    }
    response.redirect(303, roundUrl(response.locals.base, roundId));
  });

  router.post('/rounds/:roundId/registrations/:registrationId/edit', async (request, response, next) => {
    const roundId = parseId(request.params.roundId);
    const registrationId = parseId(request.params.registrationId);
    if (roundId === undefined || registrationId === undefined) return next();
    const formId = `edit-registration-${registrationId}`;
    const input = validateRegistration(request.body);
    if (!input.ok) return render(response, { status: 400, form: { id: formId, ...input } });

    const result = await dependencies.rounds.updateRegistration(roundId, registrationId, input.value);
    if (result === 'not-found') return render(response, { status: 404, message: REGISTRATION_GONE });
    if (result === 'duplicate') {
      return render(response, {
        status: 409,
        form: { id: formId, values: input.values, errors: { name: DUPLICATE_NAME } },
      });
    }
    response.redirect(303, roundUrl(response.locals.base, roundId));
  });

  router.post('/rounds/:roundId/registrations/:registrationId/delete', async (request, response, next) => {
    const roundId = parseId(request.params.roundId);
    const registrationId = parseId(request.params.registrationId);
    if (roundId === undefined || registrationId === undefined) return next();
    const registration = await dependencies.rounds.getRegistration(roundId, registrationId);
    if (!registration) return render(response, { status: 404, message: REGISTRATION_GONE });

    if (!confirmationMatches(request.body?.confirmation, registration.name)) {
      return render(response, {
        status: 400,
        form: {
          id: `delete-registration-${registrationId}`,
          values: {},
          errors: { confirmation: `Type "${registration.name}" exactly to confirm.` },
        },
      });
    }
    if (!(await dependencies.rounds.deleteRegistrationConfirmed(roundId, registrationId, registration.name))) {
      return render(response, { status: 409, message: 'The sign-up was changed in the meantime. Please try again.' });
    }
    response.redirect(303, roundUrl(response.locals.base, roundId));
  });

  return router;
}
