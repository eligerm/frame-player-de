// SPDX-License-Identifier: GPL-3.0-or-later
// Usage: bun jellyfin-de/scripts/native-vectors.mjs > /private/path/vectors.json
import { LAYOUTS, processingGraph } from '../audio-profile.mjs';
const rows = [];
for (const layout of LAYOUTS) {
    for (const gainDb of [0, 0.1, 3.2, 6, 12]) for (const night of [false, true]) {
        rows.push({ layout, gain: String(gainDb), dialogue: 'true', night: String(night), graph: processingGraph(layout, { enabled: true, dialogue: true, gainDb, night }) });
    }
    rows.push({ layout, gain: '6', dialogue: 'false', night: 'true', graph: processingGraph(layout, { enabled: true, dialogue: false, gainDb: 6, night: true }) });
}
console.log(JSON.stringify(rows));
