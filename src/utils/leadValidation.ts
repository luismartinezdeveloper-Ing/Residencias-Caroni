/**
 * Residencias Caroní · Altamira, Caracas
 * Utilidades de Validación Forense y Aseguramiento de Calidad de Datos (Leads VIP)
 * Arquitectura y Desarrollo: Añil Arquitectura & Ing. Luis Martinez
 */

// Lista de dominios de correos temporales, desechables y de pruebas falsas
export const DISPOSABLE_EMAIL_DOMAINS = new Set([
  'mailinator.com',
  'tempmail.com',
  'temp-mail.org',
  'guerrillamail.com',
  'guerrillamail.net',
  '10minutemail.com',
  'sharklasers.com',
  'yopmail.com',
  'yopmail.fr',
  'dispostable.com',
  'throwawaymail.com',
  'getairmail.com',
  'fakemailgenerator.com',
  'trashmail.com',
  'mytemp.email',
  'mohmal.com',
  'crazymailing.com',
  'nada.ltd',
  'inboxkitten.com',
  'generator.email',
  'dropmail.me',
  'test.com',
  'example.com',
]);

const VENEZUELA_MOBILE_PREFIXES = ['412', '414', '424', '416', '426'];
// Indicativos geográficos de Venezuela (libphonenumber, VE fixedLine).
const VENEZUELA_AREA_CODE = /^2(?:12|3[457-9]|[467]\d|[58][1-9]|9[1-6])$/;

export interface ValidationResult {
  isValid: boolean;
  error?: string;
  sanitizedValue?: string;
}

/**
 * Valida si un correo electrónico cumple con sintaxis RFC y no pertenece a un dominio temporal/desechable
 */
export function validateEmailAddress(email: string): ValidationResult {
  const trimmed = (email || '').trim().toLowerCase();
  
  if (!trimmed) {
    return { isValid: false, error: 'Por favor ingrese su correo electrónico.' };
  }

  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
  if (!emailRegex.test(trimmed)) {
    return { isValid: false, error: 'Ingrese una dirección de correo electrónico con formato válido.' };
  }

  const domain = trimmed.split('@')[1];
  if (domain && DISPOSABLE_EMAIL_DOMAINS.has(domain)) {
    return {
      isValid: false,
      error: 'Por favor utilice una dirección de correo corporativa o personal válida (no temporal).',
    };
  }

  return { isValid: true, sanitizedValue: trimmed };
}

/**
 * Valida que un número telefónico tenga la longitud y prefijo legítimos según el país
 */
export function validatePhoneNumber(rawPhone: string, countryCode: string = '+58'): ValidationResult {
  const compact = (rawPhone || '').trim().replace(/^00/, '+').replace(/[^\d+]/g, '');
  if (compact.startsWith('+') && !compact.startsWith(countryCode)) {
    return { isValid: false, error: 'El prefijo internacional no coincide con el país seleccionado.' };
  }
  const cleanedDigits = compact.startsWith('+') ? compact.slice(countryCode.length) : compact;

  if (!/^\d{6,}$/.test(cleanedDigits)) {
    return { isValid: false, error: 'Por favor ingrese un número de teléfono de contacto válido.' };
  }

  // Descartar secuencias repetitivas evidentes o spam (ej. 0000000000, 1111111111)
  if (/^(\d)\1+$/.test(cleanedDigits)) {
    return { isValid: false, error: 'El número de teléfono ingresado parece no corresponder a una línea activa.' };
  }

  // Descartar secuencias secuenciales como 1234567 u 0123456
  if ('0123456789012345'.includes(cleanedDigits) || '9876543210987654'.includes(cleanedDigits)) {
    return { isValid: false, error: 'El número de teléfono ingresado no es válido.' };
  }

  // Reglas específicas por país
  if (countryCode === '+58') {
    // Si empieza por 0, normalizarlo (ej. 0414 -> 414)
    let nationalNumber = cleanedDigits;
    if (nationalNumber.startsWith('0')) {
      nationalNumber = nationalNumber.substring(1);
    }

    if (nationalNumber.length !== 10) {
      return {
        isValid: false,
        error: 'Para Venezuela (+58), el número debe contener 10 dígitos (ej. 414 123 4567).',
      };
    }

    const prefix = nationalNumber.substring(0, 3);
    if (!VENEZUELA_MOBILE_PREFIXES.includes(prefix) && !VENEZUELA_AREA_CODE.test(prefix)) {
      return {
        isValid: false,
        error: `El prefijo "${prefix}" no corresponde a una operadora válida o un indicativo regional de Venezuela.`,
      };
    }

    return {
      isValid: true,
      sanitizedValue: nationalNumber,
    };
  }

  if (countryCode === '+1') {
    // USA / Canadá: 10 dígitos en formato NANP
    let usNumber = cleanedDigits;
    if (usNumber.length === 11 && usNumber.startsWith('1')) {
      usNumber = usNumber.substring(1);
    }

    if (usNumber.length !== 10) {
      return {
        isValid: false,
        error: 'Para Estados Unidos / Canadá (+1), el número debe contener 10 dígitos.',
      };
    }

    // Código de área no puede empezar por 0 o 1
    if (usNumber.startsWith('0') || usNumber.startsWith('1')) {
      return {
        isValid: false,
        error: 'El código de área ingresado no es válido para Norteamérica.',
      };
    }

    return { isValid: true, sanitizedValue: usNumber };
  }

  if (countryCode === '+44') {
    const nationalNumber = cleanedDigits.replace(/^0/, '');
    if (!/^[1-9]\d{8,9}$/.test(nationalNumber)) {
      return { isValid: false, error: 'El número de teléfono del Reino Unido no es válido.' };
    }
    return { isValid: true, sanitizedValue: nationalNumber };
  }

  // Otros países (+34, +57, +507, etc.): estándar E.164 entre 7 y 13 dígitos
  if (cleanedDigits.length < 7 || cleanedDigits.length > 13) {
    return {
      isValid: false,
      error: 'La cantidad de dígitos no corresponde al estándar internacional del país seleccionado.',
    };
  }

  return { isValid: true, sanitizedValue: cleanedDigits };
}

/**
 * Valida el nombre completo asegurando apellido y sin caracteres spam
 */
export function validateFullName(name: string): ValidationResult {
  const trimmed = (name || '').trim();

  if (trimmed.length < 3) {
    return { isValid: false, error: 'Por favor ingrese su nombre y apellido completo.' };
  }

  // Evitar que coloquen solo números o caracteres especiales
  if (/^[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]+$/.test(trimmed)) {
    return { isValid: false, error: 'El nombre debe contener caracteres alfabéticos válidos.' };
  }

  // Al menos dos palabras para nombre y apellido (recomendado en perfil VIP)
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length < 2) {
    return { isValid: false, error: 'Por favor ingrese tanto su nombre como su apellido.' };
  }

  return { isValid: true, sanitizedValue: trimmed };
}
