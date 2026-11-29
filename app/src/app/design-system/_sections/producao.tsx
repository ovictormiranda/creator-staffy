import { ScriptItemCard, ScriptItemList, Teleprompter, VersionedField, VideoReviewPlayer } from "@/design-system";
import { Exemplo, Secao } from "./exemplo";

const texto = "Esse vestido custa menos que um jantar fora.\nO tecido é leve e não amassa na mala.\nVeste do P ao GG, eu uso P e visto 36.\nDeixei no carrinho laranja aqui embaixo.";

export function SecaoProducao() {
  return (
    <Secao titulo="Produção">
      <Exemplo nome="ScriptItemCard">
        <ScriptItemCard
          kind="gancho"
          label="Gancho 1"
          title="Âncora de preço"
          inUse
          reference={{ label: "Ver viral de referência (1,2 mi de views)" }}
          versions={[{ text: "Esse vestido custa menos que um jantar fora.", headline: "R$ 59 e vale cada centavo", firstSecond: "Puxa a etiqueta para a câmera", source: "ref" }, { text: "Você não vai acreditar no preço desse vestido.", source: "ia" }]}
        />
      </Exemplo>
      <Exemplo nome="ScriptItemList">
        <ScriptItemList
          items={[
            { id: "m1", kind: "modulo", label: "Módulo 1", title: "Tecido", versions: [{ text: "O tecido é leve e não amassa na mala." }] },
            { id: "m2", kind: "modulo", label: "Módulo 2", title: "Tamanhos", required: true, versions: [{ text: "Veste do P ao GG, eu uso P e visto 36." }] },
          ]}
        />
      </Exemplo>
      <Exemplo nome="VersionedField">
        <VersionedField label="Headline" headline versions={["Achei o vestido do verão", { text: "O vestido que não amassa", source: "ia" }]} />
      </Exemplo>
      <Exemplo nome="VideoReviewPlayer">
        <VideoReviewPlayer
          title="Vestido estampado · vídeo 3"
          index={3}
          total={30}
          duration={38}
          fields={{ headline: ["Achei o vestido do verão"], caption: ["Leve, não amassa e veste do P ao GG. Link no carrinho laranja."], hashtags: ["#vestido #modafeminina #achadinhos #tiktokshop #verao"] }}
        />
      </Exemplo>
      <Exemplo nome="Teleprompter">
        <div style={{ height: 520 }}>
          <Teleprompter scenes={[{ label: "Cenário 1", title: "Sala", text: texto }, { label: "Cenário 2", title: "Quarto", text: texto, done: true }]} />
        </div>
      </Exemplo>
    </Secao>
  );
}
