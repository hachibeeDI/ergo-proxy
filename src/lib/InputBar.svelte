<script lang="ts">
  type Props = {
    ready: boolean;
    text: string;
    onSend: () => void;
  };

  let { ready, text = $bindable(), onSend }: Props = $props();

  function onKeyDown(ev: KeyboardEvent) {
    if (ev.key === "Enter" && !ev.shiftKey) {
      ev.preventDefault();
      onSend();
    }
  }
</script>

<section class="input-bar">
  <input
    type="text"
    bind:value={text}
    placeholder="例: 2025年の月別売上をグラフで"
    disabled={!ready}
    onkeydown={onKeyDown}
  />
  <button type="button" disabled={!ready} onclick={onSend}>送信</button>
</section>
