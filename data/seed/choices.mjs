// Editorial decisions made after reading every text: which comments stay, and small repairs.
// A pair [id, parent] places a comment under the one it answers when the site did not record it.
export const COMMENTS = {
  "ux-1084": [1093, 63527, 212036, 220949],
  "ux-52349": [79299, 79318],
  "ux-10318": [93327],
  "ux-71869": [110874, 110929, 110936, 111031, 111177, 112834, 111226, 111331],
  "ux-1803": [87522, 177794],
  "english-2171": [3399, 681856],
  "english-34": [408634, [812308, 408634], 605116, 624354],
  "english-2126": [694236, 765499, 995114, 1172663, 1445133],
  "english-155": [24443, 24565, 134531, [161809, 134531]],
  "english-16215": [1598439],
  "ell-217786": [416194, 416254, 416335, 416413],
  "ell-281310": [524786, 524972],
  "ell-164496": [329547],
  "softwareengineering-141010": [265990, 266197, 266341, [266361, 266341], 267591],
  "softwareengineering-378934": [833695, 833697, 833801, 833822, 833846, 833866, 834050, 834058, 834141],
  "softwareengineering-254979": [514369, 514370, 514392, 515540, 515546, 518628],
  "webmasters-6037": [6234, [6238, 6234]],
  "webmasters-78789": [91920],
  "webmasters-71103": [80462, 80529],
  "cooking-2579": [5285, 5340, 34762, 34770, 34822, 34824, 34833, [133577, 5285]],
  "gardening-59595": [78519, 78537, [78551, 78519]],
  "outdoors-11122": [27111, 27116, 27194, 27201, [27203, 27201], 27206, 27217],
  "outdoors-712": [791, 1939],
  "outdoors-24499": [63302, 63316],
  "crafts-2301": [2047, 2048],
  "crafts-53": [75, 488, 1558],
  "bicycles-3955": [5534, 5559],
  "diy-90405": [130048, 130049],
  "graphicdesign-12719": [62659, 83081],
  "graphicdesign-1115": [125346, 126414, 126456, 127019],
  "writing-34755": [53929, 53930, [53961, 53930], 54254],
  "linguistics-26846": [55110],
  "writing-51036": [86577, 86581, 86601],
  "skeptics-48564": [227783],
  "graphicdesign-18091": [184763, 227587],
};

const source18f = (originalTitle, originalUrl, originalDate, adaptationNote) => ({
  sourceName: "18F", originalTitle, originalUrl, originalAuthors: ["18F"], originalEditors: [], originalCommenters: [], originalDate,
  licenseId: "CC0 1.0", licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/", adaptationNote,
});

/** `replace` runs on every version and comment. A pair may start with a RegExp. */
export const FIXES = {
  "ux-1084": { replace: [["[@Dan Barak]", "[Dan Barak]"]] },
  "ux-52349": { replace: [["In addition to [Bart's answer](https://ux.stackexchange.com/a/52338/43668), I'd like to add one more reason.", "[Bart's explanation](https://ux.stackexchange.com/a/52338/43668) covers the low screen resolution. I'd like to add one more reason."]] },
  "english-155": { replace: [["[@Nohat's comment below]", "[Nohat's comment]"]] },
  "graphicdesign-1115": { replace: [[/^I like the accepted answer[^\n]*\n+/, ""]] },
  "bicycles-3955": { replace: [["@[Stephen Touset]", "[Stephen Touset]"]] },
  "cooking-2579": { replace: [[" Sincerely, an Italian. :-)", ""]] },
  "outdoors-712": { replace: [[/^(Gentle|Steep) descent/m, "- $1 descent"]] },
  "diy-90405": { replace: [[/\\\*/, " × "]] },
  "webmasters-6037": { replace: [["cone\\\\tent", "content"], [/^1\. (?=Tables)/m, ""], [/^2\. (?=Use)/m, ""]] },
  "skeptics-48564": { replace: [[/To illustrate this consider the software development lifecycle[^\n]*/, "Consider the software development lifecycle."]] },
  "hsm-47": { replace: [
    ["$(1-10^{-7})^{10^7}$", "(1 − 10⁻⁷)^10⁷"], ["$(1-10^{-7})^{-10^7}$", "(1 − 10⁻⁷)^−10⁷"],
    [/\$\\+ln x=\\+int_1\^xdt\/t\$/, "ln x = ∫ dt/t (from 1 to x)"], [/\$\\+ln x=\\+int_1\^xdx\/x\$/, "ln x = ∫ dx/x (from 1 to x)"],
    [/\$e\^x\$/, "eˣ"], [/\$e\$/, "e"], [/^EDIT\. /m, ""],
  ] },
  "18f-voice-and-tone": {
    title: "Voice stays the same, tone changes",
    versions: [{ summary: null, by: "18F", byAuthor: true, body: `What’s the difference between voice and tone?

Our **voice** is our unique personality. It can be helpful to think of voice as analogous to a person’s voice. Just as you can identify your best friend in a crowd as soon as you hear her distinctive laugh, you can use an author’s or organization’s voice to identify a piece of writing even if you haven’t seen the byline. A well-crafted voice communicates personality and values — it’s a distilled representation of an author or organization.

**Tone** is more like attitude — the emotional context of a piece. An author writing a blog post about the launch of a new product might use an enthusiastic, upbeat tone.

Your voice is a constant, but your tone is a variable. Consider the following: If you’re having an irredeemably terrible day, you might get peeved at a store associate who chirpily (and repeatedly) asks if they can help you with anything. While the associate maintained a helpful voice, they failed to shift from an energetic to a restrained tone based on your mood. As a result, their message (however valuable or well-intended) is lost on you.

To avoid going the way of the associate, think about your users’ needs in different situations. Use these needs to determine your tone.` }],
    source: source18f("Voice and tone", "https://github.com/18F/content-guide/blob/1b1723d3d5b8/_pages/our-style/voice-and-tone.md", "2023-01-01", "Excerpt. Shown here under a demo account, not by the original authors."),
  },
  "18f-service-blueprint": {
    title: "How to draw a service blueprint",
    versions: [{ summary: null, by: "18F", byAuthor: true, body: `A service blueprint is a visual representation of the start-to-finish experience of both using and supporting the delivery of a service, including staff interactions and user experience.

By communicating the full complexity of a service, service blueprints help teams find opportunities for improvement.

1. Gather information on the service through desk research and interviews with users, frontline staff, and support staff.
2. Create a diagram with four rows:
   - **User steps**: the primary action someone takes when interacting with the service
   - **Frontstage actions**: the online and offline interactions that users have with the service, including people, places where interactions occur, and physical or virtual objects that users interact with, like forms
   - **Backstage actions**: activities in the systems and processes that support the frontstage experience, but are not visible to users
   - **Support processes**: activities executed by the rest of the organization or external partners — such as ongoing data management or software licensing — that don’t fall into the other rows
3. Map the flow of each user interaction through the service. Note critical points and interactions in delivering the service, as well as any opportunities to handle interactions more efficiently or that would result in a better user experience.

Plan for 4 to 12 hours.` }],
    source: source18f("Service blueprint", "https://github.com/18F/guides/blob/debc24b34f23/content/methods/decide/service-blueprint.md", "2023-01-01", "Shortened. Shown here under a demo account, not by the original authors."),
  },
};
