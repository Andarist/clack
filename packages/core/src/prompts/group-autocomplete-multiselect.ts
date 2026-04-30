import { styleText } from 'node:util';
import type { Key } from 'node:readline';
import Prompt, { type PromptOptions } from './prompt.js';
import { findCursor } from '../utils/cursor.js';

interface OptionLike {
	value: unknown;
	label?: string;
	hint?: string;
	disabled?: boolean;
}

type FilterFunction<T extends OptionLike> = (search: string, opt: T) => boolean;

type GroupHeaderOption = {
	id: string;
	value: string;
	label: string;
	group: true;
};

type GroupItemOption<T extends OptionLike> = T & {
	id: string;
	group: string;
};

type GroupedOption<T extends OptionLike> = GroupHeaderOption | GroupItemOption<T>;

type GroupData<T extends OptionLike> = {
	key: string;
	header: GroupHeaderOption;
	items: GroupItemOption<T>[];
};

function getCursorForId<T extends { id: string }>(selectedId: string | undefined, items: T[]): number {
	if (selectedId === undefined || items.length === 0) {
		return 0;
	}

	const index = items.findIndex((item) => item.id === selectedId);
	return index !== -1 ? index : 0;
}

export interface GroupAutocompleteMultiSelectOptions<T extends OptionLike>
	extends PromptOptions<T['value'][], GroupAutocompleteMultiSelectPrompt<T>> {
	options: Record<string, T[]>;
	filter: FilterFunction<T>;
	placeholder?: string;
	initialValues?: T['value'][];
	cursorAt?: T['value'];
	selectableGroups?: boolean;
}

export default class GroupAutocompleteMultiSelectPrompt<T extends OptionLike> extends Prompt<
	T['value'][]
> {
	options: GroupedOption<T>[];
	filteredOptions: GroupedOption<T>[];
	selectedValues: T['value'][] = [];
	isNavigating = false;
	focusedOption: GroupedOption<T> | undefined;
	focusedValue: T['value'] | undefined;

	#cursor = 0;
	#groups: GroupData<T>[];
	#groupLabelMatches = new Map<string, boolean>();
	#filterFn: FilterFunction<T>;
	#lastUserInput = '';
	#placeholder: string | undefined;
	#selectableGroups: boolean;

	get cursor(): number {
		return this.#cursor;
	}

	get userInputWithCursor() {
		if (!this.userInput) {
			return styleText(['inverse', 'hidden'], '_');
		}
		if (this._cursor >= this.userInput.length) {
			return `${this.userInput}█`;
		}
		const s1 = this.userInput.slice(0, this._cursor);
		const [s2, ...s3] = this.userInput.slice(this._cursor);
		return `${s1}${styleText('inverse', s2)}${s3.join('')}`;
	}

	constructor(opts: GroupAutocompleteMultiSelectOptions<T>) {
		super(opts);

		this.#filterFn = opts.filter;
		this.#placeholder = opts.placeholder;
		this.#selectableGroups = opts.selectableGroups !== false;
		this.#groups = Object.entries(opts.options).map(([group, items], groupIndex) => ({
			key: group,
			header: {
				id: `group:${groupIndex}`,
				value: group,
				label: group,
				group: true,
			},
			items: items.map((item, itemIndex) => ({
				...item,
				id: `group:${groupIndex}:item:${itemIndex}`,
				group,
			})),
		}));
		this.options = this.#groups.flatMap((group) => [group.header, ...group.items]);
		this.filteredOptions = this.#getVisibleOptions('');
		this.selectedValues = [...(opts.initialValues ?? [])];

		const initialCursor = Math.max(
			this.options.findIndex((option) => option.group !== true && option.value === opts.cursorAt),
			0
		);
		this.#cursor = this.#normaliseCursor(initialCursor, this.filteredOptions);
		this.#syncFocus();

		this.on('key', (char, key) => this.#onKey(char, key));
		this.on('userInput', (value) => this.#onUserInputChanged(value));
	}

	protected override _isActionKey(char: string | undefined, key: Key): boolean {
		return (
			char === '\t' ||
			(this.isNavigating && key.name === 'space' && char !== undefined && char !== '')
		);
	}

	getGroupItems(group: string): T[] {
		return (this.#groups.find((entry) => entry.key === group)?.items ?? []) as unknown as T[];
	}

	isGroupSelected(group: string): boolean {
		const items = this.#groups.find((entry) => entry.key === group)?.items ?? [];
		return items.length > 0 && items.every((item) => this.selectedValues.includes(item.value));
	}

	isGroupOption(option: GroupedOption<T>): option is GroupHeaderOption {
		return option.group === true;
	}

	isOptionDisabled(option: GroupedOption<T>): boolean {
		if (this.isGroupOption(option)) {
			return !this.#selectableGroups || (this.userInput !== '' && !this.#groupLabelMatches.get(option.value));
		}
		return option.disabled === true;
	}

	#normaliseCursor(cursor: number, options: GroupedOption<T>[]) {
		if (options.length === 0) {
			return 0;
		}

		const cursorOptions = options.map((option) => ({
			disabled: this.isOptionDisabled(option),
		}));
		return findCursor(cursor, 0, cursorOptions);
	}

	#syncFocus() {
		this.focusedOption = this.filteredOptions[this.#cursor];
		if (this.focusedOption && !this.isOptionDisabled(this.focusedOption)) {
			this.focusedValue = this.isGroupOption(this.focusedOption)
				? undefined
				: this.focusedOption.value;
		} else {
			this.focusedValue = undefined;
		}
	}

	#groupMatchesSearch(group: string, search: string): boolean {
		return search !== '' && group.toLowerCase().includes(search.toLowerCase());
	}

	#getVisibleOptions(search: string): GroupedOption<T>[] {
		const visibleOptions: GroupedOption<T>[] = [];
		this.#groupLabelMatches.clear();

		for (const group of this.#groups) {
			const groupMatches = this.#groupMatchesSearch(group.key, search);
			this.#groupLabelMatches.set(group.key, groupMatches);

			const matchingItems =
				search === '' || groupMatches
					? group.items
					: group.items.filter((item) => this.#filterFn(search, item as T));

			if (search !== '' && !groupMatches && matchingItems.length === 0) {
				continue;
			}

			visibleOptions.push(group.header, ...matchingItems);
		}

		return visibleOptions;
	}

	#toggleFocusedOption(option: GroupedOption<T>) {
		if (this.isGroupOption(option)) {
			if (this.isOptionDisabled(option)) {
				return;
			}
			const items = this.#groups.find((group) => group.key === option.value)?.items ?? [];
			if (this.isGroupSelected(option.value)) {
				this.selectedValues = this.selectedValues.filter(
					(value) => !items.some((item) => item.value === value)
				);
			} else {
				this.selectedValues = Array.from(
					new Set([...this.selectedValues, ...items.map((item) => item.value)])
				);
			}
			return;
		}

		if (this.isOptionDisabled(option)) {
			return;
		}

		if (this.selectedValues.includes(option.value)) {
			this.selectedValues = this.selectedValues.filter((value) => value !== option.value);
		} else {
			this.selectedValues = [...this.selectedValues, option.value];
		}
	}

	#onKey(_char: string | undefined, key: Key): void {
		const isUpKey = key.name === 'up';
		const isDownKey = key.name === 'down';
		const isReturnKey = key.name === 'return';
		const isEmptyOrOnlyTab = this.userInput === '' || this.userInput === '\t';
		const placeholder = this.#placeholder;
		const placeholderMatchesOption =
			placeholder !== undefined &&
			placeholder !== '' &&
			this.#getVisibleOptions(placeholder).some((option) => !this.isOptionDisabled(option));

		if (key.name === 'tab' && isEmptyOrOnlyTab && placeholderMatchesOption) {
			if (this.userInput === '\t') {
				this._clearUserInput();
			}
			this._setUserInput(placeholder, true);
			this.isNavigating = false;
			return;
		}

		if (isUpKey || isDownKey) {
			const cursorOptions = this.filteredOptions.map((option) => ({
				disabled: this.isOptionDisabled(option),
			}));
			this.#cursor = findCursor(this.#cursor, isUpKey ? -1 : 1, cursorOptions);
			this.isNavigating = true;
			this.#syncFocus();
			return;
		}

		if (isReturnKey) {
			this.value = [...this.selectedValues];
			return;
		}

		if (this.focusedOption && (key.name === 'tab' || (this.isNavigating && key.name === 'space'))) {
			this.#toggleFocusedOption(this.focusedOption);
		} else {
			this.isNavigating = false;
		}
	}

	#onUserInputChanged(value: string) {
		if (value === this.#lastUserInput) {
			return;
		}

		this.#lastUserInput = value;
		this.filteredOptions = this.#getVisibleOptions(value);
		const cursor = getCursorForId(this.focusedOption?.id, this.filteredOptions);
		this.#cursor = this.#normaliseCursor(cursor, this.filteredOptions);
		this.#syncFocus();
	}
}
