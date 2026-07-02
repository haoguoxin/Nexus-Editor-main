import { EditorView } from '@codemirror/view';
import { colorDecorationExtension } from '../src/color-decoration';
import { strict as assert } from 'assert';

describe('colorDecorationExtension', () => {
  const testCases = [
    {
      name: 'hex color code',
      input: '<span style="color:#ff9900">test</span>',
      expectedColor: '#ff9900',
      kind: 'color'
    },
    {
      name: 'rgb color',
      input: '<span style="color:rgb(255, 153, 0)">test</span>',
      expectedColor: 'rgb(255, 153, 0)',
      kind: 'color'
    },
    {
      name: 'rgba color',
      input: '<span style="color:rgba(255, 153, 0, 0.5)">test</span>',
      expectedColor: 'rgba(255, 153, 0, 0.5)',
      kind: 'color'
    },
    {
      name: 'hsl color',
      input: '<span style="color:hsl(30, 100%, 50%)">test</span>',
      expectedColor: 'hsl(30, 100%, 50%)',
      kind: 'color'
    },
    {
      name: 'hsla color',
      input: '<span style="color:hsla(30, 100%, 50%, 0.5)">test</span>',
      expectedColor: 'hsla(30, 100%, 50%, 0.5)',
      kind: 'color'
    },
    {
      name: 'background hex color',
      input: '<mark style="background:#ffff00">test</mark>',
      expectedColor: '#ffff00',
      kind: 'background'
    },
    {
      name: 'background rgb color',
      input: '<mark style="background:rgb(255, 255, 0)">test</mark>',
      expectedColor: 'rgb(255, 255, 0)',
      kind: 'background'
    }
  ];

  testCases.forEach(({ name, input, expectedColor, kind }) => {
    it(`should handle ${name}`, () => {
      const view = new EditorView({
        doc: input,
        extensions: [colorDecorationExtension()],
        parent: document.body
      });

      // Check that the decorations are applied
      const decorations = view.plugin(colorDecorationExtension)?.decorations;
      assert.ok(decorations);
      assert.equal(decorations.size, 3); // 2 hidden tags + 1 style decoration

      // Check the style decoration has correct color
      const styleDecoration = Array.from(decorations).find(d => d.spec.mark?.attributes?.style);
      assert.ok(styleDecoration);
      assert.ok(styleDecoration.spec.mark?.attributes?.style?.includes(`${kind}:${expectedColor}`));

      view.destroy();
    });
  });

  it('should show raw text when cursor is inside color range', () => {
    const view = new EditorView({
      doc: '<span style="color:#ff9900">test</span>',
      extensions: [colorDecorationExtension()],
      parent: document.body
    });

    // Set cursor inside the color range
    view.dispatch({
      selection: { anchor: 5, head: 5 }
    });

    // Decorations should be removed when cursor is inside
    const decorations = view.plugin(colorDecorationExtension)?.decorations;
    assert.equal(decorations?.size, 0);

    view.destroy();
  });
});