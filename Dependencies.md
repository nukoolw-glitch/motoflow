# Dependencies

package.json declares no runtime or development packages. There is no tracked lockfile. Build uses Node fs and path. Tests also use node:assert/strict, node:crypto and node:sqlite. Tested with Node 26.13.0.

Runtime requires a Workers-compatible ES module host with Fetch, Web Crypto, D1 (DB), R2 (BUCKET) and trusted Sites identity headers. Browser features include service workers, web push and notifications. Push requires a VAPID pair and browser push services. LINE links and external catalogue image URLs remain references. Inter and Noto Sans Thai fonts, icons, logos and demo inventory are local.
