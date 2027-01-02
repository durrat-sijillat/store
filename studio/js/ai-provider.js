/**
 * Pluggable AI scene-generation slot.
 * Disabled and hidden until a paid provider is wired in.
 * Keep this module isolated: the editor must not import vendor SDKs here.
 */
export const AI_SCENE_PROVIDER = {
  id: 'none',
  enabled: false,
  label: 'توليد المشاهد بالذكاء الاصطناعي',
  /**
   * Future providers implement:
   *   generateScenes({ idea, dialect, duration, ratio }) => Promise<Scene[]>
   */
  async generateScenes() {
    throw new Error('مزوّد التوليد غير مفعّل.');
  },
};

export function isAiSceneGenerationEnabled() {
  return Boolean(AI_SCENE_PROVIDER.enabled);
}
