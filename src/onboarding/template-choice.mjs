import {
  selectableTemplateIds,
  selectableTemplateId,
  templateForBusinessType,
  templateMatchesType,
} from '../onboarding-template-choice.js';
import { validateDesign } from '../domain/store-design.js';

const labels = {
  es: [
    'Plantilla visual',
    'Automática (según tipo de comercio)',
    'Plantilla elegida',
    'Propuesta de plantilla',
    'Usar esta plantilla',
    'Conservar borrador',
    'La plantilla elegida no corresponde a este tipo de comercio. Selecciona una categoría compatible o la plantilla automática.',
    'Usar plantilla automática',
    'Esta plantilla no está disponible para el alta.',
    'Puedes continuar tu borrador sin cambiar los datos.',
    'Cargando plantillas y borrador…',
  ],
  ca: [
    'Plantilla visual',
    'Automàtica (segons tipus de comerç)',
    'Plantilla triada',
    'Proposta de plantilla',
    'Fes servir aquesta plantilla',
    'Conserva l’esborrany',
    'La plantilla triada no correspon a aquest tipus de comerç. Tria una categoria compatible o la plantilla automàtica.',
    'Fes servir la plantilla automàtica',
    'Aquesta plantilla no està disponible per a l’alta.',
    'Pots continuar l’esborrany sense canviar les dades.',
    'Carregant plantilles i esborrany…',
  ],
  en: [
    'Visual template',
    'Automatic (based on business type)',
    'Selected template',
    'Suggested template',
    'Use this template',
    'Keep draft',
    'The selected template does not match this business type. Select a compatible category or the automatic template.',
    'Use automatic template',
    'This template is not available for registration.',
    'You can continue your draft without changing its details.',
    'Loading templates and draft…',
  ],
  fr: [
    'Modèle visuel',
    'Automatique (selon le type de commerce)',
    'Modèle choisi',
    'Modèle proposé',
    'Utiliser ce modèle',
    'Conserver le brouillon',
    'Le modèle choisi ne correspond pas à ce type de commerce. Sélectionnez une catégorie compatible ou le modèle automatique.',
    'Utiliser le modèle automatique',
    'Ce modèle n’est pas disponible pour l’inscription.',
    'Vous pouvez continuer votre brouillon sans modifier ses données.',
    'Chargement des modèles et du brouillon…',
  ],
  de: [
    'Designvorlage',
    'Automatisch (nach Geschäftstyp)',
    'Gewählte Vorlage',
    'Vorgeschlagene Vorlage',
    'Diese Vorlage verwenden',
    'Entwurf behalten',
    'Die gewählte Vorlage passt nicht zu diesem Geschäftstyp. Wählen Sie eine passende Kategorie oder die automatische Vorlage.',
    'Automatische Vorlage verwenden',
    'Diese Vorlage ist für die Registrierung nicht verfügbar.',
    'Sie können den Entwurf fortsetzen, ohne die Angaben zu ändern.',
    'Vorlagen und Entwurf werden geladen…',
  ],
  nl: [
    'Visueel sjabloon',
    'Automatisch (op basis van winkeltype)',
    'Gekozen sjabloon',
    'Voorgesteld sjabloon',
    'Dit sjabloon gebruiken',
    'Concept behouden',
    'Het gekozen sjabloon past niet bij dit type winkel. Kies een passende categorie of het automatische sjabloon.',
    'Automatisch sjabloon gebruiken',
    'Dit sjabloon is niet beschikbaar voor registratie.',
    'Je kunt verder met je concept zonder gegevens te wijzigen.',
    'Sjablonen en concept laden…',
  ],
};
const names = {
  general: ['General', 'General', 'General', 'Général', 'Allgemein', 'Algemeen'],
  noctiva: ['NOCTIVA', 'NOCTIVA', 'NOCTIVA', 'NOCTIVA', 'NOCTIVA', 'NOCTIVA'],
  brasa: [
    'Brasa & Barrio',
    'Brasa & Barrio',
    'Brasa & Barrio',
    'Brasa & Barrio',
    'Brasa & Barrio',
    'Brasa & Barrio',
  ],
  cocktail: [
    'Bar / coctelería',
    'Bar / cocteleria',
    'Bar / cocktail bar',
    'Bar / bar à cocktails',
    'Bar / Cocktailbar',
    'Bar / cocktailbar',
  ],
  cafe: ['Cafeterías', 'Cafeteries', 'Coffee shops', 'Cafés', 'Cafés', 'Koffiebars'],
  restaurant: [
    'Restaurante V1',
    'Restaurant V1',
    'Restaurant V1',
    'Restaurant V1',
    'Restaurant V1',
    'Restaurant V1',
  ],
  restaurantv2: [
    'Restaurante V2',
    'Restaurant V2',
    'Restaurant V2',
    'Restaurant V2',
    'Restaurant V2',
    'Restaurant V2',
  ],
  pastry: [
    'Pastelerías',
    'Pastisseries',
    'Pastry shops',
    'Pâtisseries',
    'Konditoreien',
    'Patisserieën',
  ],
};
export function templateCopy(language) {
  return labels[language] || labels.es;
}
export function templateRecord(templates, id) {
  const record = selectableTemplateId(id) && templates?.[id];
  return record &&
    record.id === id &&
    Number.isSafeInteger(record.version) &&
    record.version > 0 &&
    validateDesign(record.layout)
    ? record
    : null;
}
export function templateDisplay(templates, id, language) {
  const row = templateRecord(templates, id);
  const index = Math.max(0, ['es', 'ca', 'en', 'fr', 'de', 'nl'].indexOf(language));
  if (!row) return '';
  return id === 'restaurant' || id === 'restaurantv2'
    ? names[id][index]
    : names[id][index] + ' · v' + row.version;
}
export function templateOptions(templates, language, type) {
  return selectableTemplateIds
    .filter(
      (id) =>
        templateRecord(templates, id) && (type === undefined || templateMatchesType(id, type)),
    )
    .map((id) => [id, templateDisplay(templates, id, language)]);
}
export { templateForBusinessType, templateMatchesType, selectableTemplateId };
