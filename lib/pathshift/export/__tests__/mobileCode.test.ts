import { describe, expect, it } from "vitest";
import { createDefaultWorkspace } from "../../../store/defaultWorkspace";
import { exportMobileCode } from "../mobileCode";

describe.each(["compose", "flutter"] as const)("%s source export", (target) => {
  it("exports every starter morph with one shared easing and externally controlled progress", () => {
    for (const frame of createDefaultWorkspace().initialFrames) {
      const { content, filename } = exportMobileCode(target, frame);
      expect(filename.endsWith(target === "compose" ? ".kt" : ".dart")).toBe(true);
      expect(content).toContain(
        target === "compose" ? "ImageVector.Builder" : "extends CustomPainter",
      );
      expect(content).toContain("progress");
      expect(content).toContain("t0 = ");
      expect(content).not.toContain("t1 = ");
      expect(content).not.toMatch(/NaN|Infinity|undefined/);
    }
  });
  it("omits hidden layers and animation machinery for a static icon", () => {
    const frame = createDefaultWorkspace().initialFrame;
    frame.animation.blocks = [];
    frame.hiddenLayerIds = [String(frame.layers[0].id)];
    frame.layers[1].rotation = 90;
    frame.name = '123 "$ unsafe';
    const { content, filename } = exportMobileCode(target, frame);
    expect(filename).toMatch(/^[a-zA-Z][a-zA-Z0-9_]*\.(kt|dart)$/);
    expect(content).not.toMatch(/Animatable|TweenAnimationBuilder|\$ unsafe/);
    if (target === "flutter") {
      expect(content.match(/canvas.save\(\)/g)).toHaveLength(2);
      expect(content.match(/canvas.restore\(\)/g)).toHaveLength(2);
      expect(content).not.toContain("path2");
    } else {
      expect(content.match(/addPath\(/g)).toHaveLength(1);
      expect(content).toContain("clearGroup()");
    }
  });
  it("rejects incompatible geometry and unsupported paint instead of dropping it", () => {
    const frame = createDefaultWorkspace().initialFrame;
    frame.animation.blocks[0].toValue = "M0 0L1 1";
    expect(() => exportMobileCode(target, frame)).toThrow(/morph-compatible/);
    frame.layers[0].strokeDasharray = "2 4";
    expect(() => exportMobileCode(target, frame)).toThrow(/dashed/);
  });
});
