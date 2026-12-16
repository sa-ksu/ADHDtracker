/**
 * Дорисовка экрана «Сегодня» после основного рендера.
 * Слои регистрируют шаг через after, а не подменяют renderToday.
 * @namespace TodayScreen
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TodayScreen = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const steps = [];

  /**
   * @param {function(): void} fn
   */
  function after(fn) {
    steps.push(fn);
  }

  function flush() {
    steps.forEach((fn) => {
      try { fn(); } catch (err) { console.error(err); }
    });
  }

  return { after, flush };
});
