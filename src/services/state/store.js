/**
 * Снимки состояния и облегчённая копия для localStorage.
 * Книги, медицинские файлы и вложенные снимки в копии не попадают.
 * Функции не меняют переданный state.
 * @namespace StateStore
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.StateStore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  /**
   * Кладёт снимок текущего дня и оставляет не больше maxDays дат.
   * Ключи — строки `YYYY-MM-DD`, лишние удаляются с самой старой.
   * @param {object} state Полное состояние приложения.
   * @param {string} today Дата снимка, `YYYY-MM-DD`.
   * @param {number} [maxDays=7] Сколько снимков хранить.
   * @returns {Object<string, object>} Новая карта снимков.
   */
  function retainSnapshots(state, today, maxDays) {
    const limit = maxDays || 7;
    const snapshots = Object.assign({}, (state && state.snapshots) || {});
    const snapCopy = clone(state);
    delete snapCopy.snapshots;
    delete snapCopy.readerBooks;
    delete snapCopy.medicalFiles;
    snapshots[today] = snapCopy;
    const keys = Object.keys(snapshots).sort();
    while (keys.length > limit) delete snapshots[keys.shift()];
    return snapshots;
  }

  /**
   * Копия состояния для localStorage: без книг, медфайлов и снимков.
   * @param {object} state Полное состояние приложения.
   * @returns {object}
   */
  function localMirror(state) {
    const mirror = clone(state);
    delete mirror.readerBooks;
    delete mirror.medicalFiles;
    delete mirror.snapshots;
    return mirror;
  }

  return { retainSnapshots, localMirror };
});
