// npm pack only includes files inside the package folder: copy the repository's licenses in.
import { copyFileSync } from 'node:fs';
for (const f of ['LICENSE', 'LICENSE-SPEC']) copyFileSync(new URL(`../../../${f}`, import.meta.url), new URL(`../${f}`, import.meta.url));
