import type { ComponentDTO } from "./components-repo";

export function sameImages(left: string[], right: string[]) {
  return left.length === right.length && left.every((image, index) => image === right[index]);
}

export async function saveComponentImages(
  id: string,
  previous: string[],
  images: string[],
): Promise<ComponentDTO> {
  const url = `/api/components/${encodeURIComponent(id)}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error("Не удалось прочитать компонент. Повторите попытку.");
    const item: ComponentDTO = await response.json();
    if (sameImages(item.data.images, images)) return item;
    if (!sameImages(item.data.images, previous))
      throw new Error("Фотографии изменились в другом окне. Обновите карточку.");
    const version = response.headers.get("ETag");
    if (!version) throw new Error("Не удалось проверить версию компонента.");
    const saved = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "If-Match": version },
      body: JSON.stringify({ data: { images } }),
    });
    if (saved.status === 409) continue;
    if (!saved.ok) {
      const result = await saved.json().catch(() => ({}));
      throw new Error(result.error ?? "Не удалось сохранить фотографии.");
    }
    return saved.json();
  }
  throw new Error("Компонент изменился. Повторите попытку.");
}
