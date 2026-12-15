import { describe, expect, test } from "bun:test";

import { filterProjects, projectIdentifier, projectMetadata, projectNameProblem, projectsFrom, type Project, type ProjectRecord } from "@/lib/projects/projects";

function record(identifier: string, values: Record<string, string>): ProjectRecord {
  return { description: identifier, metadata: Object.entries({ "ui-dimension": "project", ...values }).map(([key, value]) => ({ key, value })) };
}

const KITCHEN: Project = { identifier: "kitchen-remodel", name: "Kitchen remodel", status: "in-progress" };
const GARAGE: Project = { identifier: "garage", name: "Garage", status: "completed" };

describe("projectsFrom", () => {
  test("the last value of each wins, so a name and a status changed apart both hold", () => {
    const records = [
      record("kitchen-remodel", { "ui-label": "Kitchen remodel", "ui-status": "in-progress" }),
      record("garage", { "ui-label": "Garage", "ui-status": "not-started" }),
      record("kitchen-remodel", { "ui-status": "completed" }),
      record("kitchen-remodel", { "ui-label": "Kitchen, phase 1" })
    ];
    expect(projectsFrom(records)).toEqual([
      { identifier: "garage", name: "Garage", status: "not-started" },
      { identifier: "kitchen-remodel", name: "Kitchen, phase 1", status: "completed" }
    ]);
  });

  test("another dimension's values aren't projects; one typed by hand without a name or a known status still shows", () => {
    const records = [record("austin", { "ui-dimension": "location" }), record("P-104", { "ui-status": "paused" })];
    expect(projectsFrom(records)).toEqual([{ identifier: "P-104", name: "P-104", status: "in-progress" }]);
  });

  test("by name, numbers as numbers", () => {
    const records = ["Job 10", "job 9", "Attic"].map((name) => record(name, { "ui-label": name }));
    expect(projectsFrom(records).map((project) => project.name)).toEqual(["Attic", "job 9", "Job 10"]);
  });
});

describe("projectIdentifier", () => {
  test("the name's letters and numbers, numbered when taken", () => {
    expect(projectIdentifier("  Kitchen remodel! ", [])).toBe("kitchen-remodel");
    expect(projectIdentifier("Kitchen (remodel)", [KITCHEN])).toBe("kitchen-remodel-2");
    expect(projectIdentifier("Kitchen (remodel)", [KITCHEN, { ...KITCHEN, identifier: "kitchen-remodel-2" }])).toBe("kitchen-remodel-3");
  });

  test("any script; a name of signs alone; a long one cut", () => {
    expect(projectIdentifier("Café São José", [])).toBe("café-são-josé");
    expect(projectIdentifier("台所 改装", [])).toBe("台所-改装");
    expect(projectIdentifier("***", [])).toBe("project");
    expect(projectIdentifier(`${"a".repeat(59)} b`, [])).toBe("a".repeat(59));
  });
});

test("projectNameProblem: empty, too long, or another project's whatever its capitals; its own is fine", () => {
  expect(projectNameProblem("  ", [], null)).toBe("Enter a name.");
  expect(projectNameProblem("a".repeat(101), [], null)).toBe("Use at most 100 characters.");
  expect(projectNameProblem("KITCHEN remodel", [KITCHEN, GARAGE], null)).toBe("There's already a project with that name.");
  expect(projectNameProblem("KITCHEN remodel", [KITCHEN, GARAGE], KITCHEN)).toBeNull();
});

test("projectMetadata: everything for a new one, only what changed after, nothing for no change", () => {
  expect(projectMetadata(null, { name: " Attic ", status: "in-progress" })).toEqual([
    { key: "ui-dimension", value: "project" },
    { key: "ui-label", value: "Attic" },
    { key: "ui-status", value: "in-progress" }
  ]);
  expect(projectMetadata(KITCHEN, { name: "Kitchen remodel", status: "completed" })).toEqual([
    { key: "ui-dimension", value: "project" },
    { key: "ui-status", value: "completed" }
  ]);
  expect(projectMetadata(KITCHEN, { name: "Kitchen remodel ", status: "in-progress" })).toBeNull();
});

test("filterProjects: by part of the name, by status, or both", () => {
  expect(filterProjects([GARAGE, KITCHEN], "", "")).toEqual([GARAGE, KITCHEN]);
  expect(filterProjects([GARAGE, KITCHEN], " kit", "")).toEqual([KITCHEN]);
  expect(filterProjects([GARAGE, KITCHEN], "kit", "completed")).toEqual([]);
});
