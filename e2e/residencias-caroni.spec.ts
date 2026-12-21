import { test, expect } from '@playwright/test';

/**
 * Suite End-to-End (E2E) — Residencias Caroní · Altamira, Caracas
 * Ingeniería de Software: Ing. Luis Martinez (luismartinez.developer@gmail.com)
 */

test.describe('Residencias Caroní · Plataforma Institucional E2E', () => {
  test('portada visible y película adaptativa solo bajo demanda', async ({ page, isMobile }) => {
    const films: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('.mp4')) films.push(request.url());
    });
    await page.goto('/');

    const heroSection = page.locator('#obra');
    await expect(page.getByRole('banner').getByText('Residencias Caroní')).toBeInViewport({ ratio: 1 });
    await expect(heroSection.getByRole('heading', { name: /Altamira.*El Ávila/ })).toBeInViewport({ ratio: 1 });
    await expect(heroSection.getByRole('img')).toHaveJSProperty('complete', true);
    expect(await heroSection.getByRole('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(heroSection.getByRole('img')).toBeInViewport({ ratio: 0.99 });
    for (const name of ['Explorar residencias', 'Solicitar visita privada']) {
      await expect(heroSection.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
    }
    expect(films).toEqual([]);
    const play = heroSection.getByRole('button', { name: /Ver película/ });
    await play.click();
    const video = heroSection.locator('video');
    await expect(video).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(video).toBeFocused();
    await expect(video).toHaveJSProperty('controls', true);
    await expect(video).toHaveJSProperty('playsInline', true);
    await expect.poll(() => films.length).toBeGreaterThan(0);
    await expect(video).toHaveAttribute('src', isMobile ? /film_mobile\.mp4/ : /film\.mp4/);
    expect(await video.boundingBox()).toEqual({ x: 0, y: 0, ...page.viewportSize() });
    await expect(page.getByRole('banner')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Abrir Asesor' })).toBeHidden();
    await expect(heroSection.getByRole('heading')).toBeHidden();
    await expect(heroSection.getByRole('button')).toHaveCount(1);
    await expect(heroSection.getByRole('button', { name: 'Cerrar' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(video).toHaveCount(0);
    await expect(play).toBeFocused();
    await expect(page.getByRole('banner')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Abrir Asesor' })).toBeVisible();
    await heroSection.getByRole('button', { name: 'Explorar residencias' }).click();
    await expect(page.locator('#catalog-title')).toBeInViewport({ ratio: 1 });

    // Footer mantiene autoría institucional
    const footer = page.locator('footer');
    await expect(footer).toContainText(/RESIDENCIAS CARONÍ/i);
    await expect(footer).toContainText(/AÑIL ARQUITECTURA/i);
    await expect(footer).toContainText(/ING. LUIS MARTINEZ/i);
  });

  test('película en horizontal: cerrar, terminar o seguir al proyecto', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/en');
    const hero = page.locator('#obra');
    const play = hero.getByRole('button', { name: /Watch film/ });
    const film = hero.locator('video');
    await play.click();
    await expect(film).toHaveAccessibleName('Watch film');
    expect(await film.boundingBox()).toEqual({ x: 0, y: 0, ...page.viewportSize() });
    await page.evaluate(() => window.scrollBy(0, 96));
    const close = hero.getByRole('button', { name: 'Close' });
    await expect(close).toBeInViewport({ ratio: 1 });
    await close.click();
    await expect(play).toBeFocused();
    await expect(play).toBeInViewport({ ratio: 1 });
    await play.click();
    await film.dispatchEvent('ended');
    await expect(play).toBeFocused();
    await play.click();
    await expect(film).toBeFocused();
    await page.locator('#project-title').scrollIntoViewIfNeeded();
    await expect(film).toHaveCount(0);
    await expect(page.getByRole('banner')).toBeVisible();
  });

  test('cambia idioma ES ↔ EN en el encabezado y persiste tras recargar', async ({ page }) => {
    await page.goto('/');

    const langButton = page.getByRole('button', { name: 'EN', exact: true });
    await expect(langButton).toBeVisible({ timeout: 10_000 });
    await langButton.click();

    await expect(page.locator('#contacto')).toContainText('Request a private visit', {
      timeout: 5_000,
    });

    await page.reload();
    await expect(page.locator('#contacto')).toContainText('Request a private visit', {
      timeout: 5_000,
    });
  });

  test('la primera visita sin conexión ofrece el correo de contacto', async ({ page, context }) => {
    await page.goto('/');
    const trigger = page.locator('#obra').getByRole('button', { name: 'Solicitar visita privada' });
    await expect(trigger).toBeVisible();
    await context.setOffline(true);
    await trigger.click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Nombre y apellido').fill('Ana López');
    await dialog.getByLabel('Correo electrónico').fill('ana@visit.test');
    await dialog.getByLabel('Teléfono').fill('0261 555 1234');
    await dialog.getByRole('button', { name: 'Enviar solicitud' }).click();
    await expect(dialog.getByRole('alert').getByRole('link')).toHaveAttribute('href', /^mailto:/);
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
  });

  test('visita en inglés sin acreditar y dossier separado', async ({ page }) => {
    await page.route('**/api/leads', (route) => route.fulfill({ json: { success: true } }));
    await page.goto('/');
    await page.getByRole('button', { name: 'EN', exact: true }).click();
    const trigger = page.locator('#obra').getByRole('button', { name: 'Request a private visit' });
    await trigger.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toHaveAccessibleName('Request a private visit');
    await expect(dialog.getByLabel('Invitation code')).toHaveCount(0);
    await dialog.getByLabel('Full name').fill('Ana López');
    await dialog.getByLabel('Email address').fill('ana@visit.test');
    await dialog.getByLabel('Phone number').fill('4145551234');
    const request = page.waitForRequest('**/api/leads');
    await dialog.getByRole('button', { name: 'Send request' }).click();
    expect((await request).postDataJSON()).toMatchObject({ interestType: 'private_visit' });
    await expect(dialog.getByRole('status')).toContainText('Request received');
    expect(await page.evaluate(() => localStorage.getItem('caroni_analytics_funnel'))).not.toContain('residence_visit_');
    expect(await page.evaluate(() => localStorage.getItem('caroni_accredited'))).toBeNull();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await page.getByRole('button', { name: 'Private dossier access' }).click();
    await expect(dialog).toHaveAccessibleName('Private dossier accreditation');
    await expect(dialog.getByLabel('Invitation code')).toBeVisible();
  });

  test('galería usa <picture> con WebP y respaldo JPEG y sección de elevación responde', async ({ page, isMobile }) => {
    await page.goto('/');

    const gallery = page.locator('#galeria');
    await gallery.scrollIntoViewIfNeeded();
    await expect(gallery).toBeVisible();

    const fallback = gallery.locator('picture img').first();
    const webpSource = gallery.locator('picture source[type="image/webp"]').first();
    await expect(fallback).toHaveAttribute('src', /\.jpe?g(\?.*)?$/i);
    await expect(webpSource).toHaveAttribute('srcset', /-640\.webp 640w, .*?-1280\.webp 1280w, .*?\.webp 2400w$/);
    await expect(webpSource).toHaveAttribute('sizes', /100vw/);

    if (!isMobile) {
      await gallery.getByRole('button', { name: 'Exteriores', exact: true }).click();
      await gallery.getByRole('button', { name: /Alzado Lateral/ }).click();
      const lateral = gallery.locator('picture img[alt^="Alzado Lateral"]');
      await expect.poll(() => lateral.evaluate((img: HTMLImageElement) => img.currentSrc)).toMatch(/-640\.webp/);
    }

    const elevation = page.locator('#elevacion');
    await elevation.scrollIntoViewIfNeeded();
    await expect(elevation).toBeVisible();
  });

  test('puerta de acceso (Lead Gate) abre, valida campos y cierra con Escape', async ({ page, isMobile }) => {
    await page.goto('/');
    await page.locator('#residencias li').getByRole('button', { name: /Mirador Sur/ }).click();
    await expect(page.locator('#residence-sheet')).toHaveAccessibleName('Mirador Sur');
    if (isMobile) await page.getByRole('button', { name: 'Menú' }).click();

    const open3DBtn = page.locator('button[title="Abrir Maqueta 3D Interactiva"], button[title="Open Interactive 3D Model"]').first();
    await open3DBtn.click();

    const dialog = page.locator('[role="dialog"]').first();
    await expect(dialog).toBeVisible({ timeout: 5_000 });
    const preference = dialog.getByLabel('Residencia de preferencia');
    await expect(preference).toHaveValue('Todas / Por Definir');
    await preference.selectOption({ label: 'Jardín Norte' });
    await expect(preference).toHaveValue('Jardín Norte');

    // Cierre accesible por teclado
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('asesor de dominio funciona sin conexión PWA (Catálogo Offline)', async ({ page, context }) => {
    await page.goto('/');

    const openAdvisorBtn = page.locator('button[aria-label="Abrir Asesor"], button[aria-label="Open Advisor"]').first();
    await expect(openAdvisorBtn).toBeVisible({ timeout: 10_000 });
    await openAdvisorBtn.click();

    const advisorDialog = page.locator('[role="dialog"][aria-label*="Caroní"]').first();
    await expect(advisorDialog).toBeVisible();

    // Simular pérdida total de red y consultar el catálogo offline verificado
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));

    await expect(advisorDialog).toContainText(/Catálogo Offline|Offline Catalog/i, { timeout: 5_000 });

    const input = advisorDialog.locator('input[type="text"], textarea').first();
    await input.fill('¿Qué unidades están disponibles y qué áreas tienen?');
    const sendBtn = advisorDialog.locator('button[aria-label*="Enviar" i], button[aria-label*="Send" i]').first();
    await sendBtn.click();

    await expect(advisorDialog).toContainText(/Jardín|Mirador|m²/i, { timeout: 5_000 });

    await context.setOffline(false);
  });

  test('catálogo de componentes UI (?docs=ui) renderiza tokens y enlace de retorno', async ({ page }) => {
    await page.goto('/?docs=ui');

    await expect(page.locator('h1')).toContainText(/Design System & Componentes/i);
    await expect(page.getByText('#EFEBE0')).toBeVisible();
    await expect(page.getByText('#8C7452')).toBeVisible();
    await expect(page.getByText(/ING\. LUIS MARTINEZ/i)).toBeVisible();
  });
});
