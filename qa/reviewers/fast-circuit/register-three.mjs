// Map bare 'three' to vendored build for offline node runs.
import { register } from 'node:module';
register('./three-loader.mjs', import.meta.url);
