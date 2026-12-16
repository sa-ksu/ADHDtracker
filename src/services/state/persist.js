/**
 * Одна точка записи состояния.
 * Слои подписываются на beforeSave / afterSave и не подменяют saveState.
 * beforeSave может вернуть функцию, она вызовется после записи даже если запись упала.
 * @namespace Persist
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.Persist = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const befores = [];
  const afters = [];

  /**
   * @param {function(): (function(): void)|void} fn
   */
  function beforeSave(fn) {
    befores.push(fn);
  }

  /**
   * @param {function(): void} fn
   */
  function afterSave(fn) {
    afters.push(fn);
  }

  /**
   * @param {function(): void} write
   */
  function run(write) {
    const restores = [];
    befores.forEach((fn) => {
      const restore = fn();
      if (typeof restore === "function") restores.push(restore);
    });
    try {
      write();
    } finally {
      restores.reverse().forEach((fn) => {
        try { fn(); } catch (err) { console.error(err); }
      });
    }
    afters.forEach((fn) => {
      try { fn(); } catch (err) { console.error(err); }
    });
  }

  return { beforeSave, afterSave, run };
});
