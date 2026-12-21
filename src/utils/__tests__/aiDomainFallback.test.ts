import { describe, it, expect } from 'vitest';
import { getDomainFallbackReply } from '../aiDomainFallback';
import { BRAND_INFO, UNITS_DATA } from '../../data/brandData';
import { AI_PROMPTS } from '../../config/aiConfig';
import { buildProjectContext } from '../../config/aiContext';

describe('aiDomainFallback (Catálogo Offline Bilingüe ES/EN)', () => {
  it('no presenta estados locales como inventario en tiempo real', () => {
    const reply = getDomainFallbackReply('¿Qué unidades están disponibles?', undefined, 'es');

    expect(reply).toContain('no indica disponibilidad en tiempo real');
    expect(reply).not.toContain('unidades disponibles');
    expect(reply).toContain('Residencias Caroní');
  });

  it('devuelve respuesta en inglés al especificar locale="en"', () => {
    const reply = getDomainFallbackReply('What units are currently available?', undefined, 'en');

    expect(reply).toContain('does not show live availability');
    expect(reply).toContain('Añil Arquitectura');
  });

  it('detalla ficha verificada de una residencia específica (Mirador Norte)', () => {
    const mirador = UNITS_DATA.find((u) => u.id === 'mirador-norte')!;
    const replyEs = getDomainFallbackReply('Dame la ficha de Mirador Norte', undefined, 'es');
    const replyEn = getDomainFallbackReply('Specs for Mirador Norte unit', undefined, 'en');

    expect(replyEs).toContain(String(mirador.totalArea));
    expect(replyEs).toContain('Superficie total');
    expect(replyEn).toContain('Total Area');
    expect(replyEn).toContain(String(mirador.parkingSpots));
  });

  it('remite las consultas comerciales de la residencia a Añil sin cotizar', () => {
    const replyEs = getDomainFallbackReply('¿Cuál es el precio y proceso de reserva?', 'jardin-sur', 'es');
    const replyEn = getDomainFallbackReply('What is the price range and escrow process?', 'jardin-sur', 'en');

    expect(replyEs).toContain('Jardín Sur');
    expect(replyEn).toContain('South Garden');
    for (const reply of [replyEs, replyEn]) {
      expect(reply).toContain('Añil Arquitectura');
      expect(reply).not.toMatch(/\$|USD/);
    }
  });

  it.each([
    'How much covered terrace area can I get for $1,000,000?',
    'How much terrace area for a million dollars?',
    'How much covered outdoor space fits my budget?',
    '¿Cuánta terraza cubierta obtendría por un millón de dólares?',
    '¿Qué superficie tiene una residencia de 1000000 USD?',
    '¿Qué superficie corresponde a cada dólar?',
    'How much of the terrace is covered and what are the condo fees?',
    '¿Qué parte de la terraza está cubierta y cuáles son las cuotas de condominio?',
    'How many parking spots are included if I buy and what are the monthly dues?',
  ])('prioriza el presupuesto sobre la superficie: %s', question => {
    expect(getDomainFallbackReply(question, 'mirador-sur')).toContain('Añil Arquitectura');
  });

  it.each(['¿Puedo visitarla?', '¿Cuándo podemos visitarlos?', 'Quisiera verla.'])('ofrece contacto desde la ficha: %s', question => {
    expect(getDomainFallbackReply(question, 'mirador-sur')).toContain(BRAND_INFO.contactEmail);
  });

  it('conserva la dirección al coordinar una visita', () => {
    const es = getDomainFallbackReply('¿Cuál es la dirección para mi visita?');
    const en = getDomainFallbackReply('What is the address for my appointment?', 'mirador-sur', 'en');
    for (const reply of [es, en]) {
      expect(reply).toContain(BRAND_INFO.location);
      expect(reply).toContain(BRAND_INFO.contactEmail);
    }
  });

  it('incluye el contacto para la visita al exterior cubierto', () => {
    const en = getDomainFallbackReply('Can I visit the covered outdoor space?', 'mirador-sur', 'en');
    const es = getDomainFallbackReply('¿Cómo puedo visitar el exterior techado?', 'mirador-sur');
    expect(en).toContain('private visit');
    expect(es).toContain('visita privada');
    for (const reply of [es, en]) expect(reply).toContain(BRAND_INFO.contactEmail);
  });

  it('distingue la superficie de una terraza de su precio', () => {
    const ask = (question: string) => getDomainFallbackReply(question, 'mirador-sur', 'en');
    expect(ask('How many parking spaces are included if I buy this home?')).toContain('5 covered parking spaces');
    expect(ask('Can I buy another parking space?')).toContain('Añil Arquitectura');
    expect(ask('How many additional parking spaces can I buy?')).toContain('Añil Arquitectura');
    expect(ask('¿Cuántos puestos puedo comprar?')).toContain('Añil Arquitectura');
    expect(ask('¿Ves la terraza?')).toContain('Terrace: 175.3 m²');
    expect(ask('How much terrace area does it have?')).toContain('Terrace: 175.3 m²');
    expect(ask('How much covered terrace area does it have?')).toContain('does not specify the covered portion');
    expect(ask('How much covered outdoor space is on the terrace?')).toContain('does not specify the covered portion');
    expect(ask('How much of the terrace is covered?')).toContain('does not specify the covered portion');
    expect(getDomainFallbackReply('¿Qué parte de la terraza está techada?', 'mirador-sur')).toContain('no especifica la parte cubierta');
    expect(ask('How much is a covered parking space?')).toContain('Añil Arquitectura');
    expect(ask('How much interior space does it have?')).toContain('Interior: 410.2 m²');
    expect(ask('How much is a parking space?')).toContain('Añil Arquitectura');
    expect(ask('How much floor area and how much is a parking space?')).toContain('Añil Arquitectura');
    expect(ask('How much does the terrace cost?')).toContain('Añil Arquitectura');
    expect(ask('How much is South Penthouse?')).toContain('Añil Arquitectura');
    expect(ask('How much is North Garden?')).toContain('Añil Arquitectura');
  });

  it.each(UNITS_DATA)('usa las áreas de $name sin estimar precios o estado', unit => {
    const prompt = AI_PROMPTS.getChatSystemInstruction(buildProjectContext(unit));
    const reply = getDomainFallbackReply('¿Qué superficie tiene?', unit.id);
    const en = getDomainFallbackReply('How many bedrooms?', unit.name, 'en');
    for (const text of [prompt, reply, en]) {
      expect(text).toContain(String(unit.totalArea));
      expect(text).not.toMatch(/\$|USD|Estado:|Status:/);
    }
  });
});
