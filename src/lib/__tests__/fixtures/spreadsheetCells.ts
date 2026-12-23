/**
 * Splits a file the way a spreadsheet does, where a quote opens a quoted cell
 * only as the cell's first character and is ordinary text anywhere else.
 */
function spreadsheetCells(file: string, separator: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let atStart = true;
  let quoted = false;
  for (let i = 0; i < file.length; i += 1) {
    const char = file[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (file[i + 1] === '"') cell += file[(i += 1)];
      else quoted = false;
    } else if (atStart && char === '"') {
      quoted = true;
      atStart = false;
    } else if (char === separator || char === "\n" || char === "\r") {
      cells.push(cell);
      cell = "";
      atStart = true;
    } else {
      cell += char;
      atStart = false;
    }
  }
  return [...cells, cell];
}

/** Every cell that would run as a formula in a comma, semicolon, or tab locale. */
export function formulaCells(file: string): string[] {
  return [",", ";", "\t"].flatMap((separator) =>
    // A spreadsheet drops NUL characters when it opens the file.
    spreadsheetCells(file.replace(/^\uFEFF/, "").replaceAll("\0", ""), separator).filter(
      (cell) => /^[\s"]*[=+\-@＝＋－＠]/.test(cell) && !/^-?\d+(\.\d+)?$/.test(cell),
    ),
  );
}
