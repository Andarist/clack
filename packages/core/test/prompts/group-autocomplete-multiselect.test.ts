import { cursor } from 'sisteransi';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { default as GroupAutocompleteMultiSelectPrompt } from '../../src/prompts/group-autocomplete-multiselect.js';
import { MockReadable } from '../mock-readable.js';
import { MockWritable } from '../mock-writable.js';

describe('GroupAutocompleteMultiSelectPrompt', () => {
	let input: MockReadable;
	let output: MockWritable;

	beforeEach(() => {
		input = new MockReadable();
		output = new MockWritable();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	test('renders render() result', () => {
		const instance = new GroupAutocompleteMultiSelectPrompt({
			input,
			output,
			render: () => 'foo',
			filter: () => true,
			options: {
				group1: [{ value: 'foo' }],
			},
		});
		instance.prompt();
		expect(output.buffer).to.deep.equal([cursor.hide, 'foo']);
	});

	test('filters items and skips non-matching selectable group headers', () => {
		const instance = new GroupAutocompleteMultiSelectPrompt({
			input,
			output,
			render: () => 'foo',
			filter: (search, option) => (option.label ?? String(option.value)).toLowerCase().includes(search),
			options: {
				fruits: [{ value: 'apple', label: 'Apple' }],
				vegetables: [{ value: 'spinach', label: 'Spinach' }],
			},
		});

		instance.prompt();
		input.emit('keypress', 's', { name: 's' });
		input.emit('keypress', 'p', { name: 'p' });
		input.emit('keypress', 'i', { name: 'i' });
		input.emit('keypress', 'n', { name: 'n' });

		expect(instance.filteredOptions.map((option) => option.label)).toEqual(['vegetables', 'Spinach']);
		expect(instance.cursor).toEqual(1);
		expect(instance.focusedValue).toEqual('spinach');
	});

	test('can toggle a whole group from its header', async () => {
		const instance = new GroupAutocompleteMultiSelectPrompt({
			input,
			output,
			render: () => 'foo',
			filter: (search, option) => (option.label ?? String(option.value)).toLowerCase().includes(search),
			options: {
				vegetables: [
					{ value: 'carrot', label: 'Carrot' },
					{ value: 'spinach', label: 'Spinach' },
				],
			},
		});

		const promise = instance.prompt();
		input.emit('keypress', '', { name: 'tab' });
		input.emit('keypress', '', { name: 'return' });

		const result = await promise;
		expect(result).toEqual(['carrot', 'spinach']);
		expect(instance.selectedValues).toEqual(['carrot', 'spinach']);
	});

	test('selectableGroups false starts on first child', () => {
		const instance = new GroupAutocompleteMultiSelectPrompt({
			input,
			output,
			render: () => 'foo',
			filter: () => true,
			options: {
				group1: [{ value: 'foo', label: 'Foo' }, { value: 'bar', label: 'Bar' }],
			},
			selectableGroups: false,
		});

		instance.prompt();
		expect(instance.cursor).toEqual(1);
		expect(instance.focusedValue).toEqual('foo');
	});
});
