# People

The nine figures were made with [vrm-avatar-maker](https://github.com/ffunch/vrm-avatar-maker) (MIT, © 2026 Flemming Funch). Their bodies, skins, hair and base clothes are CC0 (public domain) assets from the MakeHuman community; the maker's `ASSETS.md` names the author of each one.

The dhotis, sarees, shawls, jewellery, marks and all movement are made in `src/people/human.js`.

To change someone, edit `src/people/cast.json`, then:

```bash
npm run people -- <folder of a vrm-avatar-maker clone> [name ...]
npx @gltf-transform/cli@4.5.1 webp public/people/<name>.glb public/people/<name>.glb --quality 88
npx @gltf-transform/cli@4.5.1 sparse public/people/<name>.glb public/people/<name>.glb
```
