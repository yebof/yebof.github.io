(function () {
  "use strict";

  var script = document.currentScript;
  if (!script) return;
  var measurementId = script.dataset.measurementId || "";
  var allowedHosts = (script.dataset.allowedHosts || "").split(",");
  if (!/^G-[A-Z0-9]+$/.test(measurementId) ||
      allowedHosts.indexOf(window.location.hostname) === -1 ||
      window.__personalSiteGa4Initialized) return;
  window.__personalSiteGa4Initialized = true;

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  window.gtag("js", new Date());
  // One automatic page_view per document. Do not override page_location with canonical.
  window.gtag("config", measurementId);

  var googleTag = document.createElement("script");
  googleTag.async = true;
  googleTag.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(measurementId);
  document.head.appendChild(googleTag);

  // GA4 enhanced measurement owns downloads with these file extensions.
  // Only supplement explicit PDF links without a supported extension (e.g. arXiv).
  var enhancedDownload = /\.(pdf|xlsx?|docx?|txt|rtf|csv|exe|key|pp(?:s|t|tx)|7z|pkg|rar|gz|zip|avi|mov|mp4|mpe?g|wmv|midi?|mp3|wav|wma)$/i;
  document.addEventListener("click", function (event) {
    if (event.defaultPrevented || event.button !== 0) return;
    var link = event.target.closest && event.target.closest('a[data-ga-download="pdf"]');
    if (!link) return;
    var url;
    try { url = new URL(link.href, window.location.href); } catch (_) { return; }
    if (!/^https?:$/.test(url.protocol) || enhancedDownload.test(url.pathname)) return;
    window.gtag("event", "file_download", {
      send_to: measurementId,
      file_extension: "pdf",
      file_name: url.pathname,
      link_url: url.href,
      link_text: link.textContent.trim() || link.getAttribute("aria-label") || "PDF",
      link_id: link.id || "",
      link_classes: link.className || ""
    });
  }, { passive: true });
}());
