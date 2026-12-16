const id = { type: ["string", "number"] };
const string = { type: "string" };
export const objectSchema = (
  properties: Record<string, unknown>,
  required = Object.keys(properties),
) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});
export const ownerLayer = { ownerId: string, layerId: id };
const command = (type: string, properties: Record<string, unknown>) =>
  objectSchema({ type: { const: type }, ...properties });
export const AGENT_BATCH_SCHEMA = objectSchema({
  expectedRevision: { type: "integer", minimum: 0 },
  commands: {
    type: "array",
    minItems: 1,
    maxItems: 100,
    items: {
      oneOf: [
        command("renameLayer", { ...ownerLayer, name: string }),
        command("setProperties", {
          ...ownerLayer,
          properties: { type: "object", minProperties: 1 },
        }),
        command("setPath", { ...ownerLayer, side: { enum: ["from", "to"] }, d: string }),
        objectSchema(
          { type: { const: "createPath" }, ownerId: string, name: string, d: string, parentId: id },
          ["type", "ownerId", "name", "d"],
        ),
        command("setTimelineBlock", {
          ownerId: string,
          block: objectSchema(
            {
              id: string,
              layerId: id,
              propertyName: string,
              fromValue: { type: ["number", "string"] },
              toValue: { type: ["number", "string"] },
              startTime: { type: "number" },
              endTime: { type: "number" },
              interpolator: string,
            },
            ["id", "layerId", "propertyName", "fromValue", "toValue", "startTime", "endTime"],
          ),
        }),
        command("removeTimelineBlock", { ownerId: string, blockId: string }),
      ],
    },
  },
});
