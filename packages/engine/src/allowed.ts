// Which tables a question reads, from the database's own parser. It may read what its view names in `readers`, the names it
// defines itself with WITH, and a few functions that make rows from values. Everything else is refused.
const MAKES_ROWS = new Set(['unnest', 'range', 'generate_series', 'json_each', 'json_tree']);

/** Throws a sentence when the parsed question reads something that is not one of `readers`. */
export function checkTables(parsed: any, readers: string[]): void {
  if (parsed.error) throw new Error(parsed.error_message);
  if (parsed.statements?.length !== 1) throw new Error('a question is one SELECT');
  const walk = (n: any, names: Set<string>): void => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { for (const x of n) walk(x, names); return; }
    // a name from WITH is known after it is defined, and inside itself only when it is recursive
    if (n.cte_map?.map?.length) {
      names = new Set(names);
      for (const { key, value } of n.cte_map.map) {
        const own = String(key).toLowerCase();
        walk(value, value.query_node?.type === 'RECURSIVE_CTE_NODE' ? new Set(names).add(own) : names);
        names.add(own);
      }
    }
    if (n.type === 'BASE_TABLE') {
      const path: string[] = n.qualified_name?.path ?? [n.catalog_name, n.schema_name, n.table_name].filter(Boolean);
      if (path.length !== 1 || !names.has(path[0].toLowerCase())) throw new Error(`this view names no reader ${path.join('.')}. It names: ${readers.join(', ') || 'none'}`);
    }
    if (n.type === 'TABLE_FUNCTION' && !MAKES_ROWS.has(String(n.function?.function_name).toLowerCase())) throw new Error(`a question cannot read ${n.function?.function_name}(). It reads what its view names in readers: ${readers.join(', ') || 'none'}`);
    if (n.type === 'SHOW_REF') throw new Error('a question is one SELECT');
    for (const [k, v] of Object.entries(n)) if (k !== 'cte_map') walk(v, names);
  };
  walk(parsed.statements[0], new Set(readers.map(s => s.toLowerCase())));
}
