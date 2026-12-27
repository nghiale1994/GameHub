import {readFileSync} from 'node:fs';
import {companyAssetIds,createCompanyDomain,createDotwRelease,createDotwSolo} from './company-release.js';
export {DOTW_VERSION} from './company-release.js';
const pack=name=>JSON.parse(readFileSync(new URL('../../../src/games/dotw/0.1.0/'+name,import.meta.url),'utf8')),packs=[pack('asset-pack.json'),pack('card-art-pack.json')];
export const companyDomainForSettings=createCompanyDomain(companyAssetIds(...packs));
export const companySoloDomainForSettings=createCompanyDomain(companyAssetIds(...packs),{solo:true});
export const dotwRelease=createDotwRelease(...packs);
export const dotwSoloRelease=createDotwSolo(...packs);
