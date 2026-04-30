import * as p from '@clack/prompts';
import color from 'picocolors';

async function main() {
	console.clear();

	p.intro(`${color.bgCyan(color.black(' Autocomplete Group Multiselect Example '))}`);

	const result = await p.autocompleteGroupMultiselect({
		message: 'Select tools by category',
		placeholder: 'Type to filter...',
		options: {
			frontend: [
				{ value: 'react', label: 'React' },
				{ value: 'svelte', label: 'Svelte' },
				{ value: 'vue', label: 'Vue' },
			],
			backend: [
				{ value: 'express', label: 'Express' },
				{ value: 'fastify', label: 'Fastify' },
				{ value: 'hono', label: 'Hono' },
			],
			tooling: [
				{ value: 'eslint', label: 'ESLint' },
				{ value: 'prettier', label: 'Prettier' },
				{ value: 'vitest', label: 'Vitest' },
			],
		},
		maxItems: 8,
	});

	if (p.isCancel(result)) {
		p.cancel('Operation cancelled.');
		process.exit(0);
	}

	p.outro(`Selected: ${color.green(result.join(', ') || 'none')}`);
}

main().catch(console.error);
