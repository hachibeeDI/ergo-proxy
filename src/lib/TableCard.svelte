<script lang="ts">
  type Props = {
    columns: string[];
    rows: (string | number)[][];
    summary: string;
  };
  let { columns, rows, summary }: Props = $props();

  function fmt(v: string | number): string {
    return typeof v === "number" ? v.toLocaleString("ja-JP") : v;
  }
</script>

<div class="card table-card">
  <h2>可視化 (table)</h2>
  <div class="table-scroll">
    <table>
      <thead>
        <tr>
          {#each columns as c, i (i)}
            <th>{c}</th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each rows as row, ri (ri)}
          <tr>
            {#each row as cell, ci (ci)}
              <td class:numeric={typeof cell === "number"}>{fmt(cell)}</td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <pre class="summary">{summary}</pre>
</div>
