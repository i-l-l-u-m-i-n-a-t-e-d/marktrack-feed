# Third-party notices

Code copied into this repository, then changed. Packages installed through npm keep their licences in `node_modules`.

| What | Where it is here | Source | Changes |
|---|---|---|---|
| UI components: button, dialog, drawer, dropdown menu, input, kbd, popover, toast, tooltip | `src/components/ui/` | [shadcn-ui/ui](https://github.com/shadcn-ui/ui) at `42c55c5e1be5`, MIT, © 2023 shadcn | Colours, radii, sizes and icons follow this app. Toasts sit above open windows |
| Colour palette | `src/app/globals.css` | [kepano/flexoki](https://github.com/kepano/flexoki) at `8d723bac4a9a`, MIT, © 2023 Steph Ango | Some steps shifted to reach WCAG AA contrast |
| List of reserved names | `src/lib/auth/reserved-usernames.ts` | [shouldbee/reserved-usernames](https://github.com/shouldbee/reserved-usernames) at `0302214e8c13`, MIT, © 2014 | Limited to names our format allows, with this app's own addresses added |

Fonts served with the site: Source Serif 4, Source Sans 3 and Source Code Pro, © Adobe and the Source Serif 4 Project
Authors, under the [SIL Open Font License 1.1](https://openfontlicense.org), installed through Fontsource.

The demo texts have their own licences, listed in [data/seed/LICENSE.md](data/seed/LICENSE.md).

## MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
