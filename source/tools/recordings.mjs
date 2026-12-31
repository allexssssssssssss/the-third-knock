// Imported release sound files only. Wooden staff responses are locally synthesized.
export const recordings=['chalk','crash','creak','crystal','leaf','page','plane','rope','rush','seats','voice','wind','yard'];
// The narrator is loaded independently, never as an incidental effect.
export const releaseAudio=[...recordings,'narrator'].sort();
