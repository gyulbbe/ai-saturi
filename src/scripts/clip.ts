/** 글을 클립보드에 담는다. 새 방식을 막은 브라우저(다른 앱 안에서 연 화면 등)에서는 옛 방식으로 담는다. */
export async function clip(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const from = document.activeElement as HTMLElement | null;
    const box = document.createElement("textarea");
    box.value = text;
    box.readOnly = true;
    box.className = "fixed top-0 left-0 opacity-0";
    document.body.append(box);
    box.select();
    const done = document.execCommand("copy");
    box.remove();
    from?.focus({ preventScroll: true });
    return done;
  }
}
