export function assertValidMarkup(): void {
    const rendered = document.body.innerHTML.replaceAll('\r', '\n').replaceAll('\0', '');
    const parsed = document.createElement('body');
    parsed.innerHTML = rendered;
    const reparsed = parsed.innerHTML;
    if (reparsed === rendered) return;

    let at = 0;
    while (rendered[at] === reparsed[at]) at++;
    const around = (html: string) => html.slice(Math.max(0, at - 80), at + 80);
    throw new Error(
        `The HTML parser builds a different DOM from the story markup.\nRendered: ${around(rendered)}\nReparsed: ${around(reparsed)}`,
    );
}
