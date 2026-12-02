/** Prevent a Select-opening press from also choosing an option on release.
 * MUI supports press-drag-release selection; trackpad taps can trigger that path
 * after the menu repositions. Require a fresh press on an option instead.
 */
export function installSelectReleaseGuard(doc = document) {
  let startedOnSelect = false;
  const down = event => {
    const target = event.target instanceof Element ? event.target : null;
    startedOnSelect = Boolean(target?.closest('.MuiSelect-select[role="combobox"]'));
  };
  const release = event => {
    const target = event.target instanceof Element ? event.target : null;
    if (startedOnSelect && target?.closest('[role="listbox"] [role="option"]')) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
    startedOnSelect = false;
  };
  const keyboard = () => { startedOnSelect = false; };
  doc.addEventListener('pointerdown', down, true);
  doc.addEventListener('mousedown', down, true);
  doc.addEventListener('mouseup', release, true);
  doc.addEventListener('keydown', keyboard, true);
  return () => {
    doc.removeEventListener('pointerdown', down, true);
    doc.removeEventListener('mousedown', down, true);
    doc.removeEventListener('mouseup', release, true);
    doc.removeEventListener('keydown', keyboard, true);
  };
}
