import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
const repo = "markpat04/orc";
const existing = JSON.parse(
  execFileSync(
    "gh",
    [
      "issue",
      "list",
      "--repo",
      repo,
      "--state",
      "all",
      "--limit",
      "100",
      "--json",
      "number,title,url",
    ],
    { encoding: "utf8" },
  ),
);
const spec = readFileSync("docs/TICKETS.md", "utf8");
const rows = spec.split("\n").filter((line) => /^\| ORC-\d+/.test(line));
const links = [];
for (const row of rows) {
  const [, id, title, dependencies, acceptance] = row
    .split("|")
    .map((s) => s.trim());
  const issueTitle = `${id}: ${title}`;
  const found = existing.find((issue) => issue.title === issueTitle);
  const body = `## Scope\n${title}\n\n## Dependencies\n${dependencies}\n\n## Acceptance\n${acceptance}\n\n## Specification\nSee docs/SPEC.md, docs/ARCHITECTURE.md and docs/RESEARCH.md in the implementation PR.\n\nValidation and review evidence must distinguish automated checks from physical hardware evaluation.`;
  const url =
    found?.url ??
    execFileSync(
      "gh",
      [
        "issue",
        "create",
        "--repo",
        repo,
        "--title",
        issueTitle,
        "--body",
        body,
      ],
      { encoding: "utf8" },
    ).trim();
  links.push(`- [${id}: ${title}](${url})`);
  console.log(url);
}
writeFileSync(
  "docs/GITHUB.md",
  `# GitHub tracking\n\nRepository: https://github.com/${repo}\n\n${links.join("\n")}\n`,
);
