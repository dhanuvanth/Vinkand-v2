(() => {
  const email = 'dhanuvanth@vinkand.com';
  const assetKeys = ['modelUrl', 'iosSrc', 'posterUrl', 'targetImageUrl'];
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const safeLink = (value, fallback = '') => {
    if (!value) return fallback;
    try {
      const url = new URL(value, document.baseURI);
      return ['http:', 'https:', 'file:', 'mailto:'].includes(url.protocol) ? value : fallback;
    } catch {
      return fallback;
    }
  };

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  }

  async function config(defaults) {
    let incoming = window.VINKAND_AR_CONFIG || window.__VINKAND_CONFIG__;
    if (!incoming && location.protocol !== 'file:') {
      try {
        const response = await fetch('./config.json');
        if (response.ok) incoming = await response.json();
      } catch {
        // Template defaults also cover unavailable configuration.
      }
    }
    const result = { ...defaults, ...incoming, contactEmail: email };
    if (incoming) {
      for (const [key, alias] of Object.entries({
        clientName: 'brandName', vertical: 'category', subtitle: 'description',
        modelSrc: 'modelUrl', finishes: 'variants',
      })) if (incoming[key] !== undefined) result[alias] = incoming[key];
      if (incoming.modelSrc && !incoming.hotspots) result.hotspots = [];
      if (incoming.modelSrc) {
        result.materialName = incoming.materialName;
        result.replaceMaterialTextures = !!incoming.replaceMaterialTextures;
      }
    }
    result.deployedUrl = result.deployUrl || location.href;
    result.embedUrl = result.deployUrl || (result.slug ? 'https://vinkand.com/ar/' + result.slug + '/' : location.href);
    result.asset = Object.fromEntries(assetKeys.map(key => [key, safeLink(result[key])]));
    if (window.__VINKAND_CONFIG__ && location.protocol === 'file:' &&
        assetKeys.some(key => result[key]?.startsWith('./assets/'))) {
      await loadScript('./local-assets.js').catch(() => {});
      Object.assign(result.asset, window.__VINKAND_LOCAL_ASSETS__);
    }
    if (location.protocol === 'file:') {
      for (const key of assetKeys) result.asset[key] = window.VINKAND_AR_ASSETS?.[result[key]] || result.asset[key];
    }
    return result;
  }

  function setStatus(value) { $('#status').textContent = value; }
  function note(value) {
    const element = $('#note');
    element.textContent = value;
    element.hidden = !value;
  }

  function dialog(title) {
    const element = document.createElement('dialog');
    const header = document.createElement('div');
    header.className = 'dialog-header';
    const heading = document.createElement('h2');
    heading.textContent = title;
    const close = button('Close', () => element.close());
    header.append(heading, close);
    element.setAttribute('aria-label', title);
    element.append(header);
    element.addEventListener('close', () => element.remove());
    document.body.append(element);
    return element;
  }

  function button(label, action) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.addEventListener('click', action);
    return element;
  }

  function exclusive(container, selected) {
    container.querySelectorAll('button').forEach(option => {
      option.setAttribute('aria-pressed', String(option === selected));
    });
  }

  function textElement(tag, text) {
    const element = document.createElement(tag);
    element.textContent = text;
    return element;
  }

  function copyButton(value, label = 'Copy') {
    const element = button(label, async () => {
      try {
        await navigator.clipboard.writeText(value);
        element.textContent = 'Copied';
      } catch {
        const temporary = textElement('textarea', value);
        element.parentNode.append(temporary);
        temporary.select();
        if (document.execCommand('copy')) {
          temporary.remove();
          element.textContent = 'Copied';
        } else {
          temporary.setAttribute('aria-label', 'Text to copy');
        }
      }
    });
    return element;
  }

  function qr(config) {
    const modal = dialog('QR Code for Mobile AR');
    const matrix = qrcode(0, 'M');
    matrix.addData(config.deployedUrl);
    matrix.make();
    const image = document.createElement('div');
    image.className = 'qr';
    image.innerHTML = matrix.createSvgTag(5, 20);
    image.setAttribute('role', 'img');
    image.setAttribute('aria-label', 'QR code for ' + config.deployedUrl);
    const link = textElement('p', config.deployedUrl);
    link.className = 'url';
    modal.append(image, link, copyButton(config.deployedUrl, 'Copy preview URL'));
    modal.showModal();
  }

  const attr = value => String(value).replace(/[&"<>]/g, char => ({
    '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;'
  })[char]);

  function embed(config, withModelViewer) {
    const modal = dialog('Embed on Your Site');
    const embedUrl = config.embedUrl;
    const snippet = (label, value) => {
      const group = document.createElement('div');
      group.className = 'control-group';
      const field = textElement('textarea', value);
      field.readOnly = true;
      field.setAttribute('aria-label', label);
      group.append(textElement('strong', label), field, copyButton(value));
      modal.append(group);
    };
    snippet('iframe', `<iframe src="${attr(embedUrl)}" title="${attr(config.title)}" width="100%" height="600" allow="camera; fullscreen; xr-spatial-tracking" style="border:0"></iframe>`);
    if (withModelViewer && config.asset.modelUrl) {
      const deployedAsset = key => attr(new URL(safeLink(config[key]), embedUrl).href);
      const ios = config.iosSrc ? ` ios-src="${deployedAsset('iosSrc')}"` : '';
      const poster = config.posterUrl ? ` poster="${deployedAsset('posterUrl')}"` : '';
      snippet('Standalone model-viewer', `<script type="module" src="https://ajax.googleapis.com/ajax/libs/model-viewer/3.4.0/model-viewer.min.js"></script>
<model-viewer src="${deployedAsset('modelUrl')}"${ios}${poster} alt="${attr(config.title)}" camera-controls ar ar-modes="webxr scene-viewer quick-look" style="width:100%;height:600px"></model-viewer>`);
    }
    modal.showModal();
  }

  function mount(config) {
    document.title = `${config.title} · ${config.brandName}`;
    for (const key of ['brandName', 'category', 'title', 'description', 'priceLabel', 'ctaText']) {
      const element = $('[data-config="' + key + '"]');
      if (element) element.textContent = config[key] || '';
    }
    $('[data-config="ctaText"]').href = safeLink(config.ctaUrl, 'mailto:' + email);
    $('#escalation').addEventListener('click', () => {
      const modal = dialog('Custom AR development');
      modal.append(
        textElement('p', 'Projects above $500 can use Unity + Imagine WebAR with ImageTracker or WorldTracker, or Needle Engine for custom browser experiences.'),
        textElement('p', 'To discuss scope and device support, email ' + email + '.')
      );
      modal.showModal();
    });
    $('#qr')?.addEventListener('click', () => qr(config));
    $('#embed')?.addEventListener('click', () => embed(config, config.template === 'model-viewer-configurator'));
  }

  window.Vinkand = { $, button, config, dialog, exclusive, mount, note, setStatus, textElement };
})();
