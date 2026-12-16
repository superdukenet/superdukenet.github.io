document.addEventListener('DOMContentLoaded', function () {
  const container = document.getElementById('searchbox');
  const panel = document.getElementById('hits');
  const status = document.getElementById('search-status');
  if (!container || !panel || !status) return;
  const hits = document.getElementById('hits-list');
  const pagination = document.getElementById('hits-pagination');
  let dismissed = false;
  let requestFailed = false;
  let latestRequest = 0;

  function updatePanel(force = false) {
    const hasQuery = Boolean(String(container.querySelector('input')?.value || '').trim());
    status.hidden = !requestFailed;
    hits.hidden = requestFailed;
    pagination.hidden = requestFailed;
    panel.hidden = dismissed || (!force && !hasQuery);
  }

  function unavailable() {
    requestFailed = true;
    updatePanel(true);
  }

  function reopenPanel() {
    dismissed = false;
    updatePanel();
  }

  container.addEventListener('input', function () { dismissed = false; });
  container.addEventListener('focusin', reopenPanel);
  container.addEventListener('click', reopenPanel);
  document.getElementById('close-search').addEventListener('click', function () {
    const input = container.querySelector('input');
    if (input) input.focus();
    dismissed = true;
    panel.hidden = true;
  });
  document.addEventListener('click', function (event) {
    if (!container.parentElement.contains(event.target)) {
      dismissed = true;
      panel.hidden = true;
    }
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !panel.hidden) {
      const input = container.querySelector('input');
      if (input) input.focus();
      dismissed = true;
      panel.hidden = true;
    }
  });
  container.parentElement.addEventListener('focusout', function (event) {
    if (event.relatedTarget && !container.parentElement.contains(event.relatedTarget)) {
      dismissed = true;
      panel.hidden = true;
    }
  });

  const algolia = window['algoliasearch/lite'];
  if (typeof instantsearch !== 'function' || !algolia || typeof algolia.liteClient !== 'function') {
    unavailable();
    return;
  }

  function archiveLink(value) {
    try {
      const url = new URL(value, window.location.origin);
      if (!['https:', 'http:'].includes(url.protocol)) return null;
      // Existing crawler records contain the live archive's absolute URLs.
      // Keep those paths on this copy of the archive, including local previews.
      if (url.origin !== window.location.origin && !['superdukenet.com', 'www.superdukenet.com', 'superdukenet.github.io'].includes(url.hostname)) return null;
      return url.pathname + url.search + url.hash;
    } catch (_error) {
      return null;
    }
  }

  function emptyResults(requests) {
    return { results: requests.map(({ params = {} }) => ({
      hits: [], nbHits: 0, nbPages: 0, page: 0,
      hitsPerPage: params.hitsPerPage || 6,
      processingTimeMS: 0, query: String(params.query || ''), params: '',
    })) };
  }

  try {
    const client = algolia.liteClient('CHBWURH18T', '7ca41a7286d6a58a7d6cf0d29038cb73');
    const search = instantsearch({
      indexName: 'www_superdukenet_com_chbwurh18t_pages',
      insights: false,
      searchClient: {
        ...client,
        search(requests) {
          const requestNumber = ++latestRequest;
          if (requests.every(request => !String(request.params?.query || '').trim())) {
            requestFailed = false;
            panel.hidden = true;
            return Promise.resolve(emptyResults(requests));
          }
          return client.search(requests).then(results => {
            if (requestNumber === latestRequest) requestFailed = false;
            return results;
          }).catch(() => {
            if (requestNumber === latestRequest) requestFailed = true;
            return emptyResults(requests);
          });
        },
      },
    });

    search.addWidgets([
      instantsearch.widgets.searchBox({
        container: '#searchbox',
        placeholder: 'Search the forum archive…',
        showReset: true,
        showSubmit: false,
      }),
      instantsearch.widgets.configure({ hitsPerPage: 6 }),
      instantsearch.widgets.hits({
        container: '#hits-list',
        templates: {
          item: function (hit, { html }) {
            const path = archiveLink(hit.url);
            const count = Array.isArray(hit.posts) ? hit.posts.length : null;
            const body = html`<strong>${hit.title || 'Untitled discussion'}</strong>${count === null ? null : html`<span>${count.toLocaleString()} post${count === 1 ? '' : 's'}</span>`}`;
            return path ? html`<a class="search-hit" href=${path}>${body}</a>` : html`<div class="search-hit">${body}</div>`;
          },
          empty: (_results, { html }) => html`<p class="search-empty">No discussions found. Try a different word or browse the forums.</p>`,
        },
        transformItems: function (items, context) {
          return context.results.query ? items : [];
        },
      }),
      instantsearch.widgets.pagination({
        container: '#hits-pagination',
        padding: 1,
        showFirst: false,
        showLast: false,
      }),
    ]);

    search.on('render', function () {
      if (search.status === 'error') {
        unavailable();
        return;
      }
      const input = container.querySelector('input');
      if (input) {
        input.setAttribute('aria-label', 'Search the forum archive');
        input.setAttribute('aria-controls', 'hits');
      }
      updatePanel();
    });
    search.on('error', unavailable);
    search.start();
  } catch (_error) {
    unavailable();
  }
});
