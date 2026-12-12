import type { InterpolatorName } from "./types";

// Shared by the resource writer and reader. The file name depends on the
// artboard, so only the curve itself identifies a generated hold on import.
export const ANDROID_HOLD_PATH = "M 0,0 L 0.9999,0 L 1,1";

const platformResources = {
  FAST_OUT_LINEAR_IN: "@android:interpolator/fast_out_linear_in",
  LINEAR_OUT_SLOW_IN: "@android:interpolator/linear_out_slow_in",
  ACCELERATE_DECELERATE: "@android:anim/accelerate_decelerate_interpolator",
  LINEAR: "@android:anim/linear_interpolator",
  FAST_OUT_SLOW_IN: "@android:interpolator/fast_out_slow_in",
} satisfies Record<InterpolatorName, string>;

export function platformInterpolator(name: string): string | undefined {
  return Object.hasOwn(platformResources, name)
    ? platformResources[name as InterpolatorName]
    : undefined;
}

const platformNames = new Map<string, InterpolatorName>();
for (const name of Object.keys(platformResources) as InterpolatorName[]) {
  const resource = platformResources[name];
  platformNames.set(resource, name);
  platformNames.set(resource.split("/")[1]!, name);
}
platformNames.set("@android:interpolator/linear", "LINEAR");
platformNames.set("@android:interpolator/accelerate_decelerate", "ACCELERATE_DECELERATE");
platformNames.set("linear", "LINEAR");

export function namedPlatformInterpolator(resource: string): InterpolatorName | undefined {
  return platformNames.get(resource);
}
