// Export PDF: shows the highlights the library chose as a document and opens Chrome's
// print window, where they can be saved as a PDF. The library leaves what to show in
// storage.session under "print:<id>", with the id in this page's #hash (exportPdf in
// library.js): { page: a page key or null for all, filters, only: filters in words }.
(async () => {
  const HL = globalThis.HL;
  const $ = (id) => document.getElementById(id);

  const name = `print:${location.hash.slice(1)}`;
  const job = (await chrome.storage.session.get(name))[name];
  const stored = job ? await chrome.storage.local.get(job.page) : {};
  const { pages } = HL.data.filterAndSort(HL.data.toPages(stored), job ? job.filters : {});
  if (!pages.length) {
    // Reopened after Chrome was closed, or the highlights were deleted since.
    $('printHelp').textContent = 'There is nothing to print here anymore. Export again from the library.';
    $('printButton').hidden = true;
    return;
  }

  const pictures = await HL.pictures.dataUrlsOf(pages);
  const doc = new DOMParser().parseFromString(HL.data.toHtml(pages, { filters: job.only, pictures }), 'text/html');
  document.head.append(doc.querySelector('style'));
  $('document').replaceWith(doc.querySelector('main'));
  // Chrome suggests the title as the file name.
  document.title = `highlights-${HL.data.dayKey(Date.now())}`;

  $('printButton').addEventListener('click', () => window.print());
  // Images still loading would be left out of the PDF.
  await Promise.all([...document.querySelectorAll('.picture')].map((img) => img.decode().catch(() => {})));
  // Let the page appear before the print window covers it.
  requestAnimationFrame(() => setTimeout(() => window.print()));
})();
