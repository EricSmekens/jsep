const PLUS_CODE = 43; // +
const MINUS_CODE = 45; // -

const plugin = {
	name: 'assignment',

	assignmentOperators: new Set([
		'=',
		'*=',
		'**=',
		'/=',
		'%=',
		'+=',
		'-=',
		'<<=',
		'>>=',
		'>>>=',
		'&=',
		'^=',
		'|=',
		'||=',
		'&&=',
		'??=',
	]),
	updateOperators: [PLUS_CODE, MINUS_CODE],
	assignmentPrecedence: 0.9,

	init(jsep) {
		const updateNodeTypes = [jsep.IDENTIFIER, jsep.MEMBER_EXP];
		plugin.assignmentOperators.forEach(op => jsep.addBinaryOp(op, plugin.assignmentPrecedence, true));

		jsep.hooks.add('gobble-token', function gobbleUpdatePrefix(env) {
			const code = this.code;
			if (plugin.updateOperators.some(c => c === code && c === this.expr.charCodeAt(this.index + 1))) {
				this.index += 2;
				env.node = {
					type: 'UpdateExpression',
					operator: code === PLUS_CODE ? '++' : '--',
					argument: this.gobbleTokenProperty(this.gobbleIdentifier()),
					prefix: true,
				};
				if (!env.node.argument || !updateNodeTypes.includes(env.node.argument.type)) {
					this.throwError(`Unexpected ${env.node.operator}`);
				}
			}
		});

		jsep.hooks.add('after-token', function gobbleUpdatePostfix(env) {
			if (env.node) {
				const code = this.code;
				if (plugin.updateOperators.some(c => c === code && c === this.expr.charCodeAt(this.index + 1))) {
					if (!updateNodeTypes.includes(env.node.type)) {
						this.throwError(`Unexpected ${env.node.operator}`);
					}
					this.index += 2;
					env.node = {
						type: 'UpdateExpression',
						operator: code === PLUS_CODE ? '++' : '--',
						argument: env.node,
						prefix: false,
					};
				}
			}
		});

		jsep.hooks.add('after-expression', function gobbleAssignment(env) {
			if (env.node) {
				// Note: Binaries can be chained in a single expression to respect
				// operator precedence (i.e. a = b = 1 + 2 + 3)
				// Update all binary assignment nodes in the tree
				updateBinariesToAssignments(env.node, this);
			}
		});

		function isAssignmentTarget(node, allowPattern) {
			if (updateNodeTypes.includes(node.type)) {
				return true;
			}
			if (allowPattern) {
				if (node.type === jsep.ARRAY_EXP) {
					return node.elements.every(element => !element || isPatternElement(element));
				}
				if (node.type === 'ObjectExpression') {
					return node.properties.every(property => isPatternElement(property.type === 'Property' ? property.value : property));
				}
			}
			return false;
		}

		function isPatternElement(node) {
			if (node.type === 'SpreadElement') {
				return isAssignmentTarget(node.argument, true);
			}
			if (node.type === 'AssignmentExpression' && node.operator === '=') {
				return isAssignmentTarget(node.left, true);
			}
			return isAssignmentTarget(node, true);
		}

		function updateBinariesToAssignments(node, parser) {
			if (plugin.assignmentOperators.has(node.operator)) {
				if (!isAssignmentTarget(node.left, node.operator === '=')) {
					parser.throwError('Invalid left-hand side in assignment');
				}
				node.type = 'AssignmentExpression';
				updateBinariesToAssignments(node.left, parser);
				updateBinariesToAssignments(node.right, parser);
			}
			else if (!node.operator) {
				Object.values(node).forEach((val) => {
					if (val && typeof val === 'object') {
						updateBinariesToAssignments(val, parser);
					}
				});
			}
		}
	},
};
export default plugin;
