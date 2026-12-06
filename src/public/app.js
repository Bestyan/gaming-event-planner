// Progressive enhancement only: every feature also works without JavaScript.
(() => {
  const REFRESH_INTERVAL_MS = 5000;
  let lastServerHtml = '';

  // GitHub-style removal: keep "Remove" disabled until the expected text is typed (server re-checks).
  function setupConfirmations(root) {
    for (const input of root.querySelectorAll('input[data-expected]')) {
      const button = input.form?.querySelector('button[type="submit"]');
      if (!button) continue;
      const update = () => {
        button.disabled = input.value.trim().normalize('NFC') !== input.dataset.expected;
      };
      input.addEventListener('input', update);
      update();
    }
  }

  function isDirty(live) {
    return [...live.querySelectorAll('form input:not([type=hidden]), form textarea')].some(
      (element) => element.value !== element.defaultValue,
    );
  }

  function isBusy(live) {
    const active = document.activeElement;
    return (
      isDirty(live) ||
      Boolean(active?.closest('form')) ||
      Boolean(live.querySelector('details[open], dialog[open]'))
    );
  }

  // Dialogs rendered with `open` (a form with errors) are upgraded to modal dialogs.
  function openRenderedDialogs(root) {
    for (const dialog of root.querySelectorAll('dialog[open]')) {
      dialog.close();
      dialog.showModal();
    }
  }

  async function refresh() {
    const live = document.getElementById('live');
    if (!live || document.hidden || isBusy(live)) return;
    try {
      const response = await fetch(location.pathname, { cache: 'no-store', headers: { Accept: 'text/html' } });
      if (!response.ok) return;
      const parsedDocument = new DOMParser().parseFromString(await response.text(), 'text/html');
      const next = parsedDocument.getElementById('live');
      if (!next || next.innerHTML === lastServerHtml || isBusy(live)) return;
      lastServerHtml = next.innerHTML;
      live.replaceWith(next);
      setupConfirmations(next);
    } catch {
      // Network hiccups are fine; the next tick retries.
    }
  }

  // Cancelled dialogs discard their unsaved input.
  document.addEventListener(
    'close',
    (event) => {
      const form = event.target instanceof HTMLDialogElement ? event.target.querySelector('form') : null;
      if (!form) return;
      form.reset();
      for (const input of form.querySelectorAll('input[data-expected]')) input.dispatchEvent(new Event('input'));
    },
    true,
  );

  // Fallback for browsers without native invoker commands (commandfor/command attributes).
  if (!('command' in HTMLButtonElement.prototype)) {
    document.addEventListener('click', (event) => {
      const button = event.target instanceof Element ? event.target.closest('button[commandfor]') : null;
      const dialog = button && document.getElementById(button.getAttribute('commandfor'));
      if (!(dialog instanceof HTMLDialogElement)) return;
      if (button.getAttribute('command') === 'close') dialog.close();
      else if (!dialog.open) dialog.showModal();
    });
  }

  const live = document.getElementById('live');
  if (live) lastServerHtml = live.innerHTML;
  setupConfirmations(document);
  openRenderedDialogs(document);
  if (document.body.dataset.autorefresh === 'true') setInterval(refresh, REFRESH_INTERVAL_MS);
})();
