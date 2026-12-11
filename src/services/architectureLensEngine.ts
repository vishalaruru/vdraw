import { LensId, LensGenerationResult } from '../types/architectureLens';
import {
  generateC4ContextLens,
  generateC4ContainerLens,
  generateSequenceLens,
} from './lenses/coreLenses';
import { generateGenericDomainLens } from './lenses/domainLenses';

import { ALL_LENS_DEFINITIONS } from './lenses/lensDefinitions';

export { ALL_LENS_DEFINITIONS } from './lenses/lensDefinitions';
export { wrapInMxfile } from './lenses/lensUtils';
export {
  generateC4ContextLens,
  generateC4ContainerLens,
  generateSequenceLens,
} from './lenses/coreLenses';
export { generateGenericDomainLens } from './lenses/domainLenses';

/**
 * Master dispatcher: Generates any of the 20+ architecture lenses.
 */
export function generateArchitectureLens(lensId: LensId, rawXml: string): LensGenerationResult {
  switch (lensId) {
    case 'c4_context':
      return generateC4ContextLens(rawXml);
    case 'c4_container':
      return generateC4ContainerLens(rawXml);
    case 'sequence':
      return generateSequenceLens(rawXml);
    default:
      return generateGenericDomainLens(lensId, rawXml);
  }
}

/**
 * Generates a single multi-page Draw.io (.drawio) workbook containing all 21 architecture lenses.
 */
export function generateFullWorkbookXml(rawXml: string): string {
  const diagramPages: string[] = [];
  ALL_LENS_DEFINITIONS.forEach((def) => {
    const res = generateArchitectureLens(def.id, rawXml);
    const match = res.drawioXml.match(/<diagram\b[^>]*>[\s\S]*?<\/diagram>/);
    if (match) {
      diagramPages.push(match[0]);
    }
  });
  return `<mxfile host="Electron" modified="${new Date().toISOString()}" agent="DATK/ArchitectureLensWorkbook" version="24.0.0">\n${diagramPages.join('\n')}\n</mxfile>`;
}
