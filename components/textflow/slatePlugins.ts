import { Editor, Transforms, Element as SlateElement, Node, Path } from 'slate';

/**
 * Slate plugin for TextFlow editor.
 * Prevents structural changes that would break the block model.
 */
export function withTextFlow(editor: Editor): Editor {
  const { normalizeNode, deleteBackward, deleteForward } = editor;

  // Prevent merging across element type boundaries
  editor.deleteBackward = (unit) => {
    const { selection } = editor;
    if (selection && selection.anchor.offset === 0) {
      const [node, path] = Editor.node(editor, selection);
      if (path.length > 0) {
        const parentPath = Path.parent(path);
        const [parentNode] = Editor.node(editor, parentPath);
        if (SlateElement.isElement(parentNode) && parentPath[0] > 0) {
          const prevPath = Path.previous(parentPath);
          const [prevNode] = Editor.node(editor, prevPath);
          if (
            SlateElement.isElement(prevNode) &&
            SlateElement.isElement(parentNode) &&
            prevNode.type !== parentNode.type
          ) {
            // Different type boundary — don't merge
            return;
          }
        }
      }
    }
    deleteBackward(unit);
  };

  editor.deleteForward = (unit) => {
    const { selection } = editor;
    if (selection) {
      const [node, path] = Editor.node(editor, selection);
      if (path.length > 0) {
        const parentPath = Path.parent(path);
        const [parentNode] = Editor.node(editor, parentPath);
        if (SlateElement.isElement(parentNode)) {
          const text = Node.string(parentNode);
          if (selection.anchor.offset === text.length) {
            const nextPath = Path.next(parentPath);
            if (Editor.hasPath(editor, nextPath)) {
              const [nextNode] = Editor.node(editor, nextPath);
              if (
                SlateElement.isElement(nextNode) &&
                nextNode.type !== parentNode.type
              ) {
                // Different type boundary — don't merge
                return;
              }
            }
          }
        }
      }
    }
    deleteForward(unit);
  };

  // Ensure the document always has at least one element
  editor.normalizeNode = (entry) => {
    const [node, path] = entry;
    if (path.length === 0 && Editor.isEditor(node) && node.children.length === 0) {
      Transforms.insertNodes(editor, {
        type: 'narration',
        blockId: 'empty',
        children: [{ text: '' }],
      });
      return;
    }
    normalizeNode(entry);
  };

  return editor;
}
