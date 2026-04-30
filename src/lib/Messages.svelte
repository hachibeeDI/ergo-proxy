<script module lang="ts">
  export type Role = "user" | "assistant" | "system" | "query";
  export type Message = { role: Role; text: string };
</script>

<script lang="ts">
  type Props = { messages: Message[] };
  let { messages }: Props = $props();

  let listEl: HTMLOListElement | undefined = $state();

  $effect(() => {
    void messages.length;
    if (listEl) listEl.scrollTop = listEl.scrollHeight;
  });
</script>

<div class="card">
  <h2>会話</h2>
  <ol id="messages" bind:this={listEl}>
    {#each messages as m, i (i)}
      <li class={m.role}>{m.text}</li>
    {/each}
  </ol>
</div>
