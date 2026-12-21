import { expect, test, type Page } from '@playwright/test';
declare const axe: typeof import('axe-core');

const origin = 'https://residencias-caroni.vercel.app';

test.describe('HTML editorial sin JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  for (const [lang, path, heading] of [
    ['es', '/', 'Ocho residencias'],
    ['en', '/en', 'Eight distinctive homes'],
  ] as const) {
    test(`contenido y metadatos ${lang}`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.locator('h1')).toContainText(heading);
      await expect(page.locator('#project-title')).toHaveText(lang === 'en' ? 'Between mountain and valley' : 'Entre la montaña y el valle');
      await expect(page.locator('#architecture-title')).toHaveText(lang === 'en' ? 'The curve of the terraces' : 'La curva de las terrazas');
      await expect(page.locator('section[aria-labelledby="architecture-title"]')).toContainText('Juan Carlos Láncara');
      await expect(page.locator('#residencias li')).toHaveCount(8);
      await expect(page.locator('main a[href^="mailto:"]')).toBeVisible();
      await expect(page.locator('footer')).toContainText('Ing. Luis Martinez');
      await expect(page.locator('footer')).toContainText('Añil Arquitectura');
      await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', origin + path);
      for (const language of ['es', 'en', 'x-default']) {
        await expect(page.locator(`link[hreflang="${language}"]`)).toHaveAttribute('href', origin + (language === 'en' ? '/en' : '/'));
      }
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', origin + path);
      await expect(page.locator('meta[name=description]')).toHaveAttribute('content', lang === 'en' ? /Eight homes/ : /Ocho residencias/);
      const schema = JSON.parse(await page.locator('script[type="application/ld+json"]').innerText());
      expect(schema.url).toBe(origin + path);
      expect(schema.numberOfAccommodationUnits).toBe(8);
    });
  }

  test('robots y sitemap no caen en la SPA', async ({ request }) => {
    const robots = await request.get('/robots.txt');
    expect(robots.status()).toBe(200);
    expect(robots.headers()['content-type']).toContain('text/plain');
    expect(await robots.text()).toContain(`Sitemap: ${origin}/sitemap.xml`);
    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.status()).toBe(200);
    expect(sitemap.headers()['content-type']).toMatch(/(text|application)\/xml/);
    const xml = await sitemap.text();
    expect(xml.match(/<loc>.*?<\/loc>/g)).toEqual([`<loc>${origin}/</loc>`, `<loc>${origin}/en</loc>`]);
  });
});

async function audit(page: Page, selector: string) {
  const violations = await page.evaluate(async (selector) => {
    const result = await axe.run(selector, {
      rules: { 'label-content-name-mismatch': { enabled: true }, 'target-size': { enabled: true } },
    });
    return result.violations.map(({ id, nodes }) => [id, nodes.map(n => [n.target, n.failureSummary])]);
  }, selector);
  expect(violations).toEqual([]);
}

test('Altamira: el paisaje da paso a la terraza y reaparece al retroceder', async ({ page }) => {
  await page.goto('/');
  const story = page.locator('#proyecto');
  const landscape = story.locator('section').first();
  const terraces = story.locator('section').last();
  const scroll = (fraction: number) => story.evaluate((el, fraction) => {
    window.scrollBy(0, el.getBoundingClientRect().top + (el.offsetHeight - innerHeight) * fraction);
  }, fraction);
  const caption = story.getByText(/Panorámica ilustrativa/);
  const opacity = () => caption.evaluate(el => Number(getComputedStyle(el.parentElement!).opacity));
  await scroll(0);
  await expect(landscape).toHaveCSS('position', 'sticky');
  await expect(landscape.getByText(/octava transversal/)).toHaveCSS('position', 'static');
  await expect(landscape.getByText(/octava transversal/)).toBeInViewport({ ratio: 1 });
  await expect(caption).toBeInViewport();
  await expect.poll(opacity).toBeGreaterThan(0.98);
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  await audit(page, '#proyecto');
  await scroll(0.45);
  await expect.poll(opacity).toBe(0);
  await expect(landscape).toBeInViewport({ ratio: 0.99 });
  await expect(terraces).toBeInViewport({ ratio: 0.4 });
  await expect.poll(() => terraces.evaluate(el => parseFloat(getComputedStyle(el).borderTopLeftRadius)))
    .toBeGreaterThan(35);
  await scroll(1);
  await expect(terraces.getByText(/techo de madera/)).toHaveCSS('position', 'static');
  await expect(terraces.getByText(/techo de madera/)).toBeInViewport({ ratio: 1 });
  await expect(terraces.getByText('Arq. Juan Carlos Láncara')).toBeInViewport();
  await expect.poll(() => terraces.locator('img').evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  await scroll(0);
  await expect.poll(opacity).toBeGreaterThan(0.98);
  await story.getByRole('button', { name: 'Reducir movimiento' }).click();
  await expect(landscape).toHaveCSS('position', 'relative');
  await expect(page.locator('#jardin-norte button').first()).toHaveAttribute('aria-pressed', 'true');
  await scroll(0.45);
  await expect.poll(opacity).toBe(1);
  await expect(terraces).toHaveCSS('border-top-left-radius', '0px');
});

test('Jardín Norte: la curva se abre con el scroll y el botón permite volver', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  const passage = page.locator('#jardin-norte');
  await expect(passage.locator('img')).toHaveCount(2);
  await expect(passage.locator('img').last()).toHaveAttribute('loading', 'lazy');
  const title = passage.getByRole('heading');
  const opacity = () => title.evaluate(el => Number(getComputedStyle(el).opacity));
  const jump = passage.getByRole('button', { name: 'Entrar al salón' });
  await passage.evaluate(el => el.scrollIntoView({ block: 'start' }));
  await expect(title).toContainText('La terraza');
  await expect(jump).toBeInViewport({ ratio: 1 });
  await expect.poll(() => passage.locator('img').evaluateAll(images =>
    images.every(img => img.naturalWidth > 0 && img.currentSrc.includes('.webp'))
  )).toBe(true);
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  await audit(page, '#jardin-norte');

  await passage.evaluate(el => window.scrollBy(0, (el.offsetHeight - innerHeight) / 2));
  await expect(title).toHaveCSS('opacity', '0');
  await expect.poll(() => passage.locator('clipPath path').evaluate(el => (el as SVGPathElement).getBBox().width))
    .toBeGreaterThan(0.4);
  await passage.evaluate(el => el.scrollIntoView({ block: 'end' }));
  await expect.poll(opacity).toBeGreaterThan(0.99);
  await expect(title).toContainText('El salón');
  await audit(page, '#jardin-norte');
  const back = passage.getByRole('button', { name: 'Volver a la terraza' });
  await back.focus();
  await page.keyboard.press('Enter');
  await expect(jump).toBeFocused();
  await expect.poll(opacity).toBeGreaterThan(0.99);
  await jump.click();
  await expect(back).toBeFocused();
  await expect.poll(opacity).toBeGreaterThan(0.99);
  await page.locator('#catalog-title').scrollIntoViewIfNeeded();
  await expect(page.locator('#catalog-title')).toBeInViewport();
  expect(errors).toEqual([]);
});

test('North Garden: movimiento reducido y cambio de vista en horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/en');
  const passage = page.locator('#jardin-norte');
  await passage.evaluate(el => el.scrollIntoView({ block: 'start' }));
  const reduce = passage.getByRole('button', { name: 'Reduce motion' });
  await expect(reduce).toHaveAttribute('aria-pressed', 'true');
  await expect(passage.getByRole('img')).toHaveCount(1);
  await passage.getByRole('button', { name: 'Enter living room' }).click();
  await expect(passage.getByRole('heading')).toContainText('The living room');
  await expect(passage.getByRole('button', { name: 'Back to terrace' })).toBeInViewport({ ratio: 1 });
  await expect(passage.getByRole('img')).toHaveCount(1);
  await reduce.click();
  await expect(reduce).toHaveAttribute('aria-pressed', 'false');
});

test('axe en la portada, galería, planos, contacto y acceso privado', async ({ page, isMobile }) => {
  test.setTimeout(60000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const heavy: string[] = [];
  page.on('request', (request) => {
    if (/\.mp4|\.glb|three-vendor|Architectural3DModal|GoogleMaps3DSiteView/.test(request.url())) heavy.push(request.url());
  });
  await page.goto('/');
  await expect(page.locator('#obra button').first()).toBeVisible();
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  await audit(page, 'body');
  const smallTargets = await page.locator('button:visible, a:visible:not(.sr-only)').evaluateAll(elements =>
    elements.filter(el => {
      const rect = el.getBoundingClientRect();
      return rect.width < 44 || rect.height < 44;
    }).map(el => el.outerHTML.slice(0, 150))
  );
  expect(smallTargets).toEqual([]);
  const gallery = page.locator('#galeria');
  await gallery.scrollIntoViewIfNeeded();
  await expect(gallery.locator('[data-thumb-index]')).toHaveCount(8);
  await expect(gallery.getByRole('heading', { level: 3 })).toContainText('Desde la calle');
  if (isMobile) {
    await page.setViewportSize({ width: 400, height: 540 });
    await page.getByRole('button', { name: 'Menú' }).click();
    await page.locator('#main-nav').getByRole('button', { name: 'GALERÍA' }).click();
    const counter = await gallery.getByText('01 / 08', { exact: true }).boundingBox();
    const advisor = await page.getByRole('button', { name: 'Abrir Asesor' }).boundingBox();
    expect(counter!.x + counter!.width).toBeLessThan(advisor!.x);
    const next = await gallery.getByRole('button', { name: 'Siguiente imagen' }).boundingBox();
    expect(next!.x + next!.width).toBeLessThan(advisor!.x);
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await gallery.getByRole('button', { name: 'Pantalla completa' }).click();
  const story = page.getByRole('dialog').getByRole('heading', { level: 3 });
  await expect(story).toContainText('Desde la calle');
  await page.keyboard.press('ArrowRight');
  await expect(story).toContainText('El pórtico');
  await page.keyboard.press('Escape');
  await expect(story).toHaveCount(0);
  await gallery.getByRole('button', { name: /^Todas/ }).click();
  expect(await gallery.locator('[data-thumb-index]').count()).toBeGreaterThan(8);
  await gallery.getByRole('button', { name: 'Planta Baja', exact: true }).click();
  const selected = gallery.locator('[data-thumb-index="0"]');
  await expect(selected).toHaveAccessibleName(new RegExp((await selected.innerText()).trim(), 'i'));
  await audit(page, '#galeria');
  await page.locator('#elevacion').scrollIntoViewIfNeeded();
  await expect(page.locator('#elevacion source')).toHaveAttribute('srcset', /-640\.webp\?v=\d+ 640w, .* 1280w, .* 1920w/);
  await audit(page, '#elevacion');
  await page.locator('#contacto').scrollIntoViewIfNeeded();
  await audit(page, 'body');
  await page.locator('#contacto button').first().click();
  await audit(page, '[role="dialog"]');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  if (isMobile) await page.getByRole('button', { name: 'Menú' }).click();
  const model = page.getByRole('button', { name: 'MAQUETA 3D', exact: true });
  await model.focus();
  await page.keyboard.press('Enter');
  const gate = page.getByRole('dialog');
  await expect(gate.getByLabel(/Nombre y Apellido/)).toBeVisible();
  await expect(gate).toHaveCSS('opacity', '1');
  await audit(page, '[role="dialog"]');
  expect(heavy).toEqual([]);
});

test('de la galería a los planos y la visita al anochecer', async ({ page }) => {
  await page.goto('/');
  const gallery = page.locator('#galeria');
  const plans = page.locator('#elevacion');
  const contact = page.locator('#contacto');
  const night = contact.getByRole('img');
  const scale = () => night.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a);
  await gallery.getByRole('button', { name: 'Ver Planos Técnicos' }).click();
  await expect(plans).toBeFocused();
  await expect(plans.locator('h2')).toBeInViewport({ ratio: 1 });
  const expand = plans.getByRole('button', { name: 'Ver a pantalla completa' });
  await expand.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(expand).toBeFocused();
  await plans.getByRole('button', { name: 'Planificar una visita' }).click();
  await expect(contact).toBeFocused();
  await expect(contact.getByRole('button', { name: 'Solicitar visita privada' })).toBeInViewport({ ratio: 1 });
  await expect(contact.getByRole('link', { name: /WhatsApp/ })).toHaveAttribute('href', /^https:\/\/wa\.me\//);
  await expect(contact.getByRole('link', { name: /@/ })).toHaveAttribute('href', /^mailto:/);
  await expect.poll(() => night.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect.poll(scale).toBe(1);
  await contact.evaluate(el => scrollBy(0, el.getBoundingClientRect().top - innerHeight * 0.6));
  await expect.poll(scale).toBeGreaterThan(1.05);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(scale).toBe(1);
});

test('la fachada se detiene al elegir y permite volver a cada una de las ocho residencias', async ({ page }) => {
  await page.goto('/');
  const catalog = page.locator('#residencias');
  const facade = catalog.locator('.catalog-facade');
  const scale = () => facade.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a);
  const approach = () => catalog.evaluate(el => scrollBy(0, el.getBoundingClientRect().top - innerHeight * 0.72));
  await approach();
  await expect.poll(scale).toBeGreaterThan(1.1);
  await catalog.evaluate(el => el.scrollIntoView());
  await expect.poll(scale).toBe(1);
  await expect.poll(() => facade.locator('img').evaluate(img => img.naturalWidth > 0 && img.currentSrc.endsWith('.webp'))).toBe(true);
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  await audit(page, '#residencias');

  const sheet = catalog.getByRole('article');
  for (const level of ['Mirador', 'Residencia 03', 'Residencia 02', 'Jardín']) {
    for (const side of ['Norte', 'Sur']) {
      const name = level + ' ' + side;
      const home = catalog.getByRole('button', { name: new RegExp(name) });
      const { width, height } = (await home.boundingBox())!;
      await home.click({ position: { x: width * (side === 'Norte' ? 0.85 : 0.15), y: height / 2 } });
      await expect(sheet).toBeFocused();
      await expect(sheet).toHaveAccessibleName(name);
      await expect(sheet).toContainText(side === 'Norte' ? 'Norte / El Ávila' : 'Sur / Valle');
      await sheet.getByRole('button', { name: 'Volver al selector' }).click();
      await expect(home).toBeFocused();
      await expect(home).toHaveAttribute('aria-pressed', 'true');
      await expect(home).toBeInViewport({ ratio: 1 });
      await expect(catalog.getByRole('button', { name: 'Lista', exact: true })).toBeInViewport({ ratio: 1 });
      await expect.poll(scale).toBe(1);
    }
  }
  await approach();
  await expect.poll(scale).toBeGreaterThan(1.1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(scale).toBe(1);
});

test('ficha: el asesor conserva la selección y no carga la maqueta', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/chat', route => route.fulfill({
    contentType: 'text/event-stream',
    body: 'data: {"text":"South Penthouse: 585.5 m²"}\n\ndata: [DONE]\n\n',
  }));
  const modelRequests: string[] = [];
  page.on('request', req => {
    if (/Architectural3DModal|\.glb\b/.test(req.url())) modelRequests.push(req.url());
  });
  await page.goto('/en');
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  await page.locator('#residencias li').getByRole('button', { name: /South Penthouse/ }).click();
  const sheet = page.locator('#residence-sheet');
  const advisor = sheet.getByRole('button', { name: 'Ask the advisor' });
  await advisor.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('South Penthouse');
  await expect(dialog.getByRole('link', { name: /Añil/ })).toHaveAttribute('href', /^mailto:.*subject=South%20Penthouse/);
  await expect(dialog).toHaveCSS('opacity', '1');
  await audit(page, '[role="dialog"]');
  await dialog.getByRole('textbox').fill('What is the area?');
  const chat = page.waitForRequest('**/api/chat');
  await dialog.getByRole('button', { name: 'Send question' }).click();
  expect((await chat).postDataJSON()).toMatchObject({ unitId: 'mirador-sur', locale: 'en' });
  await expect(dialog).toContainText('585.5 m²');
  await dialog.getByRole('button', { name: 'Minimize advisor' }).click();
  await expect(dialog).toHaveCount(0);
  await page.locator('#residencias li').getByRole('button', { name: /North Penthouse/ }).click();
  await expect(sheet).toHaveAccessibleName('North Penthouse');
  await page.getByRole('button', { name: 'Expand advisor' }).click();
  await expect(dialog).toContainText('South Penthouse: 585.5 m²');
  await dialog.getByRole('button', { name: 'Minimize advisor' }).click();
  await page.locator('#residencias li').getByRole('button', { name: /South Penthouse/ }).click();
  await advisor.click();
  await expect(dialog).toContainText('585.5 m²');
  await page.keyboard.press('Escape');
  await expect(advisor).toBeFocused();
  const model = sheet.getByRole('button', { name: 'View in 3D' });
  await model.click();
  await expect(dialog).toHaveAccessibleName('South Penthouse');
  await expect(dialog.getByLabel('Full name')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(model).toBeFocused();
  await expect(sheet).toHaveAccessibleName('South Penthouse');
  expect(modelRequests).toEqual([]);
});

async function prepareMiradorSurGate(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/leads', route => route.fulfill({ json: { success: true } }));
  await page.goto('/');
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  await page.locator('#residencias li').getByRole('button', { name: /Mirador Sur/ }).click();
  const sheet = page.locator('#residence-sheet');
  await sheet.getByRole('button', { name: 'Ver en 3D' }).click();
  const gate = page.getByRole('dialog', { name: 'Mirador Sur', exact: true });
  await gate.getByLabel('Nombre y Apellido').fill('Ana López');
  await gate.getByLabel('Correo electrónico').fill('ana@visit.test');
  await gate.getByLabel('WhatsApp / Teléfono').fill('4145551234');
  const model = page.getByRole('dialog', { name: /3D.*Mirador Sur/ });
  return { gate, sheet, model };
}

test('sin WebGL ofrece el alzado 2D y permite volver a la ficha con Escape', async ({ page }) => {
  await page.addInitScript(() => {
    const canvas = HTMLCanvasElement.prototype;
    canvas.getContext = new Proxy(canvas.getContext, {
      apply: (getContext, element, args) =>
        args[0].startsWith('webgl') ? null : Reflect.apply(getContext, element, args),
    });
  });
  const { gate, sheet, model } = await prepareMiradorSurGate(page);
  await gate.getByRole('button', { name: 'Abrir visor 3D' }).click();
  await expect(model.getByText(/explorar el alzado 2D/)).toBeVisible();
  await expect(model.getByRole('button', { name: /REINTENTAR VISTA 3D/ })).toBeInViewport();
  await audit(page, '[role="dialog"]');
  await model.getByRole('button', { name: /^Asesor/ }).click();
  const advisor = model.getByRole('dialog', { name: /Asesor/ });
  await expect(advisor).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(advisor).toBeHidden();
  await expect(model).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(model).toBeHidden();
  await expect(sheet).toHaveAccessibleName('Mirador Sur');
});

test('ficha: la selección prevalece sobre la maqueta guardada tras un registro simulado', async ({ page }) => {
  test.slow(); // Dos aperturas de WebGL con renderizado por software en CI.
  await page.addInitScript(() => {
    localStorage.setItem('residencias_caroni_3d_workspace_v1', JSON.stringify({
      selectedUnitId: 'jardin-norte', activeFloorFilter: 'PB',
      camera: { rotationX: 1, rotationY: 1, zoom: 1 },
    }));
  });
  const { gate, sheet, model } = await prepareMiradorSurGate(page);
  const request = page.waitForRequest('**/api/leads');
  const geometry = page.waitForResponse(response =>
    response.url().includes('/models/residencias_caroni_studio.glb') && response.ok(),
    { timeout: 30000 }
  );
  await gate.getByRole('button', { name: 'Abrir visor 3D' }).click();
  expect((await request).postDataJSON()).toMatchObject({ unitInterest: 'Mirador Sur' });
  await expect(model).toBeVisible({ timeout: 30000 });
  await geometry;
  await expect(model.getByRole('button', { name: 'Vista General' })).toHaveAttribute('aria-pressed', 'true');
  await expect(model.locator('canvas').first()).toBeVisible({ timeout: 30000 });
  await expect(model.getByRole('region', { name: 'Residencia activa' })).toBeVisible({ timeout: 30000 });
  await audit(page, '[role="dialog"]');
  await model.getByRole('button', { name: 'Cerrar Maqueta 3D' }).click();
  await expect(sheet).toHaveAccessibleName('Mirador Sur');
  await page.locator('#residencias li').getByRole('button', { name: /Residencia 03 Norte/ }).click();
  await sheet.getByRole('button', { name: 'Ver en 3D' }).click();
  await expect(page.getByRole('dialog', { name: /3D.*Residencia 03 Norte/ })).toBeVisible({ timeout: 30000 });
});

test('fichas públicas: alzado, lista, planos, medidas y solicitud de una residencia', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/leads', route => route.fulfill({ json: { success: true } }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Explorar residencias' }).click();
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  const catalog = page.locator('#residencias');
  const sheet = catalog.getByRole('article');
  const units = catalog.getByRole('listitem').getByRole('button');
  await expect(units).toHaveCount(8);
  await expect(catalog.getByRole('button', { name: 'Alzado 2D' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sheet).toContainText('558,81 m²');
  await expect(sheet).toContainText('471,64 m²');
  await expect(catalog).not.toContainText(/comprometida|en reserva|disponible|USD|\$/i);

  await catalog.getByRole('button', { name: 'Lista' }).click();
  await expect(units.first()).toContainText('Norte / El Ávila');
  await catalog.getByRole('button', { name: 'Alzado 2D' }).click();
  await units.filter({ hasText: 'Mirador Sur' }).press('Enter');
  await expect(sheet).toHaveAccessibleName('Mirador Sur');
  await expect(sheet).toBeFocused();
  await expect(sheet.locator('source')).toHaveAttribute('srcset', /-640\.webp 640w, .*?-1280\.webp 1280w/);
  await sheet.getByRole('button', { name: 'Siguiente imagen' }).click();
  await expect(sheet.getByRole('img')).toHaveAccessibleName(/Salón/);
  await sheet.getByRole('button', { name: 'Plano' }).click();
  await sheet.getByRole('button', { name: 'Planta privada' }).click();
  await expect(sheet.getByRole('img')).toHaveAccessibleName(/Suite principal y 2 habitaciones/);
  await audit(page, '#residencias');

  if (isMobile) {
    await page.setViewportSize({ width: 390, height: 568 });
    const back = sheet.getByRole('button', { name: 'Volver al selector' });
    await back.click();
    await units.last().click();
    await back.click();
    await expect(units.last()).toBeFocused();
    await expect(units.last()).toBeInViewport({ ratio: 1 });
    await units.filter({ hasText: 'Mirador Sur' }).click();
    await back.click();
  }
  await catalog.getByRole('button', { name: 'Lista' }).click();
  await expect(units).toHaveCount(8);
  await expect(units.filter({ hasText: 'Mirador Sur' })).toHaveAttribute('aria-pressed', 'true');
  await units.filter({ hasText: 'Residencia 03 Sur' }).click();
  await expect(sheet).toContainText('323,79 m²');
  await expect(sheet).toContainText('92,01 m²');
  await expect(sheet).toContainText('415,80 m²');
  await sheet.getByRole('button', { name: 'Plano' }).click();
  await expect(sheet.getByRole('img')).toHaveAccessibleName(/Planta única/);
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await expect(sheet).toHaveAccessibleName('Residence 03 South');
  await expect(sheet).toContainText('South / Valley');
  await sheet.getByRole('button', { name: 'ft²' }).click();
  await expect(sheet).toContainText('3,485 ft²');
  await audit(page, '#residencias');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  const trigger = sheet.getByRole('button', { name: 'Request a private visit' });
  await trigger.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Residence 03 South');
  await dialog.getByLabel('Full name').fill('Ana López');
  await dialog.getByLabel('Email address').fill('ana@visit.test');
  await dialog.getByLabel('Phone number').fill('4145551234');
  const request = page.waitForRequest('**/api/leads');
  await dialog.getByRole('button', { name: 'Send request' }).click();
  expect((await request).postDataJSON()).toMatchObject({ interestType: 'private_visit', unitInterest: 'Residencia 03 Sur' });
  await expect(dialog.getByRole('status')).toContainText('Request received');
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

test('el recorrido distingue una ficha explorada de la predeterminada y un intento de una solicitud recibida', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let attempts = 0;
  await page.route('**/api/leads', route => route.fulfill({ json: { success: ++attempts > 1 } }));
  const steps = ['catalog_view', 'residence_engaged', 'residence_visit_open', 'residence_visit_requested'];
  const events = () => page.evaluate(names => {
    const records = JSON.parse(localStorage.getItem('caroni_analytics_funnel') || '[]');
    return records.filter((r: { event: string }) => names.includes(r.event));
  }, steps);
  await page.goto('/');
  await page.getByRole('button', { name: 'Explorar residencias' }).click();
  await expect.poll(events).toEqual([expect.objectContaining({ event: 'catalog_view' })]);
  const sheet = page.locator('#residence-sheet');
  await sheet.getByRole('button', { name: 'Siguiente imagen' }).click();
  await expect.poll(events).toHaveLength(2);
  await sheet.getByRole('button', { name: 'Solicitar visita privada' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nombre y Apellido', { exact: false }).fill('Ana López');
  await dialog.getByLabel('Correo electrónico').fill('ana@visit.test');
  await dialog.getByLabel('Teléfono').fill('4145551234');
  const submit = dialog.getByRole('button', { name: 'Enviar solicitud' });
  await submit.click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  expect(await events()).toHaveLength(3);
  const accepted = page.waitForResponse(response => response.url().endsWith('/api/analytics')
    && response.request().postDataJSON().event === 'residence_visit_requested');
  await submit.click();
  await expect(dialog.getByRole('status')).toBeVisible();
  expect((await accepted).status()).toBe(202);
  expect(await events()).toEqual(steps.map(event => ({
    event, timestamp: expect.any(String), props: event === 'catalog_view' ? { locale: 'es' } : { locale: 'es', unitId: 'jardin-norte' },
  })));
  await page.goto('/en?docs=ui');
  const summary = page.getByRole('region', { name: 'From catalogue to visit' });
  await expect(summary.locator('dd')).toHaveText(['1', '1', '1', '1']);
  await page.goto('/?docs=ui');
  const localSummary = page.getByRole('region', { name: 'Del catálogo a la visita' });
  await expect(localSummary.locator('dd')).toHaveText(['1', '1', '1', '1']);
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  await audit(page, '[aria-labelledby="funnel-title"]');
});

test('los capítulos en inglés quedan visibles bajo el menú fijo', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(isMobile ? { width: 360, height: 568 } : { width: 1024, height: 768 });
  await page.goto('/en');
  await expect(page.locator('#obra button').first()).toBeVisible();
  const header = page.getByRole('banner');
  for (const [button, title] of [
    ['THE PROJECT', 'Between mountain and valley'],
    ['GALLERY', 'Gallery'],
    ['PLANS', 'Plans and sections'],
    ['CONTACT', 'A private introduction to Caroní'],
  ]) {
    if (isMobile) await header.locator('[aria-controls="main-nav"]').click();
    await header.getByRole('button', { name: button, exact: true }).click();
    const heading = page.getByRole('heading', { name: title, exact: true });
    await expect(heading).toBeInViewport({ ratio: 1 });
    expect((await heading.boundingBox())!.y).toBeGreaterThanOrEqual((await header.boundingBox())!.height);
  }
  await page.locator('footer').getByRole('button', { name: 'Residences' }).click();
  await expect(page.locator('#residencias')).toBeFocused();
  await expect(page.locator('#catalog-title')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: '2D elevation' })).toHaveAttribute('aria-pressed', 'true');
  await header.getByRole('button', { name: 'Residencias Caroní' }).click();
  await expect(page.locator('#obra')).toBeFocused();
  if (isMobile) {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.getByRole('button', { name: /South Penthouse/ }).click();
    await expect(page.locator('#residence-name')).toHaveText('South Penthouse');
    await page.getByRole('button', { name: 'Back to selector' }).click();
    await expect(page.getByRole('button', { name: /South Penthouse/ })).toBeFocused();
    await header.locator('[aria-controls="main-nav"]').click();
    await header.getByRole('button', { name: 'CONTACT', exact: true }).click();
    await expect(page.locator('#contacto h2')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#contacto').getByRole('button', { name: 'Request a private visit' })).toBeInViewport({ ratio: 1 });
  }
});

test('teclado, lupa, foco de diálogos e historial de idioma', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/en');
  await page.getByRole('button', { name: 'ES', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', origin + '/');
  await page.goBack();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', origin + '/en');
  await page.getByRole('button', { name: 'Explore residences' }).press('Enter');
  await expect(page.locator('#residencias')).toBeFocused();
  for (const section of ['#galeria', '#elevacion']) {
    const viewer = page.locator(section);
    const loupe = viewer.getByRole('button', { name: /2×/ }).first();
    await loupe.press('Enter');
    await page.keyboard.press('ArrowRight');
    await expect(viewer.locator('button[aria-pressed=true]:focus')).toBeVisible();
    await page.keyboard.press('Escape');
    const open = viewer.getByRole('button', { name: /fullscreen/i });
    await open.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('button:focus')).toBeVisible();
    await page.keyboard.press('Shift+Tab');
    await expect(dialog.locator('button:focus')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(open).toBeFocused();
  }
});

test('la lupa reutiliza la imagen visible al perder la conexión', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('#obra button').first()).toBeVisible();
  for (const section of ['#galeria', '#elevacion']) {
    const viewer = page.locator(section);
    await viewer.scrollIntoViewIfNeeded();
    const original = viewer.locator('picture img:not([alt=""])').first();
    await expect.poll(() => original.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    const displayed = await original.evaluate((img: HTMLImageElement) => img.currentSrc);
    expect(displayed).toMatch(/-(640|1280)\.webp/);
    await context.setOffline(true);
    await viewer.getByRole('button', { name: /2×/ }).first().press('Enter');
    const lens = viewer.locator('img.max-w-none');
    await expect(lens).toHaveJSProperty('currentSrc', displayed);
    await expect(lens).toHaveJSProperty('complete', true);
    expect(await lens.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    await context.setOffline(false);
  }
});

test('la lupa inactiva conserva el foco al recorrer la galería', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Explorar residencias' }).click();
  const gallery = page.locator('#galeria');
  const loupe = gallery.getByRole('button', { name: 'Lupa 2×' });
  await loupe.focus();
  for (const index of [1, 2]) {
    await page.keyboard.press('ArrowRight');
    await expect(gallery.locator(`[data-thumb-index="${index}"]`)).toHaveAttribute('aria-pressed', 'true');
    await expect(loupe).toBeFocused();
  }
});
