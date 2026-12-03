import Phaser from "phaser";

export const SHARP_BILINEAR_PIPELINE_KEY = "CaptureQuestSharpBilinear";

const SHARP_BILINEAR_FRAG_SHADER = [
  "#define SHADER_NAME CAPTUREQUEST_SHARP_BILINEAR_FS",
  "#ifdef GL_FRAGMENT_PRECISION_HIGH",
  "precision highp float;",
  "#else",
  "precision mediump float;",
  "#endif",
  "uniform sampler2D uMainSampler;",
  "uniform vec2 uTexSize;",
  "uniform float uScale;",
  "varying vec2 outTexCoord;",
  "varying float outTintEffect;",
  "varying vec4 outTint;",
  "void main ()",
  "{",
  "    vec2 uv = outTexCoord;",
  "    if (uScale > 1.0 && uTexSize.x > 0.0 && uTexSize.y > 0.0)",
  "    {",
  "        vec2 p = outTexCoord * uTexSize - 0.5;",
  "        vec2 ip = floor(p);",
  "        vec2 fp = p - ip;",
  "        vec2 fpSharp = clamp((fp - 0.5) * uScale + 0.5, 0.0, 1.0);",
  "        uv = (ip + 0.5 + fpSharp) / uTexSize;",
  "    }",
  "    vec4 texture = texture2D(uMainSampler, uv);",
  "    vec4 texel = vec4(outTint.bgr * outTint.a, outTint.a);",
  "    vec4 color = texture * texel;",
  "    if (outTintEffect == 1.0)",
  "    {",
  "        color.rgb = mix(texture.rgb, outTint.bgr * outTint.a, texture.a);",
  "    }",
  "    else if (outTintEffect == 2.0)",
  "    {",
  "        color = texel;",
  "    }",
  "    gl_FragColor = color;",
  "}",
].join("\n");

/**
 * Sharp-bilinear pixel-art magnification pipeline.
 *
 * Keeps texel interiors razor-sharp while limiting linear interpolation to a
 * single output-pixel band along each texel boundary, eliminating shimmer and
 * glimmer during subpixel camera scrolling or non-integer display scaling.
 */
export class SharpBilinearPipeline extends Phaser.Renderer.WebGL.Pipelines.SinglePipeline {
  constructor(game: Phaser.Game) {
    super({
      game,
      name: SHARP_BILINEAR_PIPELINE_KEY,
      fragShader: SHARP_BILINEAR_FRAG_SHADER,
    });
  }

  onBind(gameObject?: Phaser.GameObjects.GameObject): void {
    super.onBind(gameObject);
    const textured = gameObject as
      | (Phaser.GameObjects.GameObject & {
          texture?: { source?: Array<{ width: number; height: number }> };
          scene?: Phaser.Scene;
        })
      | undefined;
    const source = textured?.texture?.source?.[0];
    const width = source?.width ?? 0;
    const height = source?.height ?? 0;
    const zoom = textured?.scene?.cameras?.main?.zoom ?? 1;
    const dpr =
      typeof window !== "undefined" && Number.isFinite(window.devicePixelRatio)
        ? Math.max(1, window.devicePixelRatio)
        : 1;
    this.set2f("uTexSize", width, height);
    this.set1f("uScale", Math.max(1, zoom * dpr));
  }
}

export function ensureSharpBilinearPipeline(scene: Phaser.Scene): boolean {
  const renderer = scene.game?.renderer as
    | (Phaser.Renderer.WebGL.WebGLRenderer & {
        pipelines?: Phaser.Renderer.WebGL.PipelineManager;
      })
    | undefined;
  if (!renderer || !("gl" in renderer) || !renderer.gl || !renderer.pipelines) {
    return false;
  }
  if (!renderer.pipelines.has(SHARP_BILINEAR_PIPELINE_KEY)) {
    renderer.pipelines.add(
      SHARP_BILINEAR_PIPELINE_KEY,
      new SharpBilinearPipeline(scene.game),
    );
  }
  return renderer.pipelines.has(SHARP_BILINEAR_PIPELINE_KEY);
}
