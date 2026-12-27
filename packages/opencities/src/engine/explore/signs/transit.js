import { coverage, load } from './fonts.js';
const tube = { family: 'SMS Daikonic Transit Sans', weight: 600, file: 'DaikonicTransitSans-VF.woff2' };
const helvetica = 'Helvetica, "Helvetica Neue", Arial, sans-serif';
export function transitFont(system, text) {
    switch (system) {
        case 'nyc':
        case 'bart':
            return { family: helvetica, weight: 700, fonts: [] };
        case 'tube':
            return { family: `"${tube.family}", sans-serif`, weight: tube.weight, fonts: [tube] };
        case 'metro':
        case 'muni':
        case 'vta':
        case 'skyline': {
            const face = system === 'metro' ? 'Barlow Condensed' : 'Barlow';
            const { fonts } = coverage(text.normalize('NFC'), face);
            return { family: fonts.map(f => `"${f.family}", `).join('') + 'sans-serif', weight: 600, fonts };
        }
        default: throw new RangeError(`Unknown transit system: ${system}`);
    }
}
export async function loadTransitFonts(system, text, options) {
    const face = transitFont(system, text);
    await load(face.fonts, options);
    return face;
}
