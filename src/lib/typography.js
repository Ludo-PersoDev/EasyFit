// Espaces insécables du français : évite un « ? » ou une unité seuls en début de ligne.
export const keepTogether = (text) =>
  text
    .replace(/ ([?!:;»%×])/g, '\u00a0$1')
    .replace(/([«×]) /g, '$1\u00a0')
    .replace(/(\d) (?=(kg|reps?|min|s|km|km\/h|\/km)(?![a-zà-ÿ]))/g, '$1\u00a0')
