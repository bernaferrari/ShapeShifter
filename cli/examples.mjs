import { createProject, apply, inspect, preview } from "./dist/sdk.js";
import { readFile, writeFile } from "node:fs/promises";
const dir = new URL("../public/examples/", import.meta.url);
const svg = (d) =>
  `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="${d}" fill="none" stroke="#4263eb" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const load = (name) => readFile(new URL(name + ".svg", dir), "utf8");
function animated(d, name, duration, propertyName, toValue) {
  const project = createProject(svg(d), undefined, duration, name);
  const { revision, owners } = inspect(project);
  const layerId = owners[1].layers[0].id;
  const ownerId = "icon";
  return apply(project, {
    expectedRevision: revision,
    commands: [
      { type: "setProperties", ownerId, layerId, properties: { pivotX: 12, pivotY: 12 } },
      {
        type: "setTimelineBlock",
        ownerId,
        block: {
          id: "animate",
          layerId,
          propertyName,
          startTime: 0,
          endTime: duration,
          fromValue: 0,
          toValue,
          interpolator: "LINEAR",
        },
      },
    ],
  }).project;
}
const menu = (paths) =>
  `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">${paths.map((d) => `<path d="${d}" stroke="#4263eb" stroke-width="2" stroke-linecap="round" fill="none"/>`).join("")}</svg>`;
const projects = {
  heart: createProject(await load("heart"), await load("star"), 400, "Heart"),
  check: animated("M4 12 L10 18 L20 6", "Check", 320, "trimPathEnd", 1),
  menu: createProject(
    menu(["M4 6L20 6", "M4 12L20 12", "M4 18L20 18"]),
    menu(["M6 6L18 18", "M12 12L12 12", "M6 18L18 6"]),
    240,
    "Menu",
  ),
  spinner: animated(
    "M12 3 C17 3 21 7 21 12 C21 17 17 21 12 21 C7 21 3 17 3 12",
    "Spinner",
    800,
    "rotation",
    360,
  ),
};
for (const [id, p] of Object.entries(projects)) {
  await writeFile(new URL(id + ".pathshift", dir), JSON.stringify(p));
  await writeFile(new URL(id + ".png", dir), (await preview(p)).data);
}
