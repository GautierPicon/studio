import { useEditorStore } from '../../store/editorStore';
import { createDocument } from './designs';

/** The open design as a serialisable document. */
export function currentDocument() {
  const state = useEditorStore.getState();
  return createDocument({
    name: state.designName, generator: state.generator, seed: state.seed, params: state.params,
    width: state.width, height: state.height, layers: state.layers,
    ...(state.printFinish ? { printFinish: state.printFinish } : {}),
    ...(state.animation ? { animation: state.animation } : {}),
  });
}
