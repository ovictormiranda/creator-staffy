import type { Metadata } from "next";
import { TextoLegal, type SecaoLegal } from "../_componentes/TextoLegal";

export const metadata: Metadata = {
  title: "Termos de uso",
  description: "As regras de uso do Creator Staffy.",
};

const SECOES: SecaoLegal[] = [
  {
    titulo: "O serviço",
    corpo: (
      <p>
        O Creator Staffy, da Miranda Labs (CNPJ 60.991.097/0001-73), ajuda
        creators de TikTok Shop a roteirizar, gravar e multiplicar vídeos. Ele
        está em teste fechado: o acesso é por convite e não há cobrança nesta
        fase. O serviço é para maiores de 18 anos.
      </p>
    ),
  },
  {
    titulo: "Sua conta",
    corpo: (
      <p>
        Você entra com o seu e-mail e é responsável por manter o acesso a ele
        seguro. Avise a gente em{" "}
        <a href="mailto:suporte@creatorstaffy.com.br">suporte@creatorstaffy.com.br</a> se perceber qualquer
        acesso que não foi seu.
      </p>
    ),
  },
  {
    titulo: "Seu conteúdo",
    corpo: (
      <p>
        Seus vídeos, roteiros e textos são seus. Você nos dá uma licença
        limitada para processá-los e armazená-los apenas para prestar o serviço
        a você.
      </p>
    ),
  },
  {
    titulo: "Uso aceitável",
    corpo: (
      <p>
        Não envie conteúdo ilegal nem vídeos de terceiros que você não tem o
        direito de usar.
      </p>
    ),
  },
  {
    titulo: "TikTok e TikTok Shop",
    corpo: (
      <p>
        Você continua seguindo as políticas do TikTok e do TikTok Shop. Nesta
        fase, o Creator Staffy não posta por você: a publicação é sempre sua.
      </p>
    ),
  },
  {
    titulo: "Inteligência artificial",
    corpo: (
      <p>
        Roteiros, cortes e textos são sugestões geradas com ajuda de IA. Revise
        tudo antes de publicar; a decisão final é sua.
      </p>
    ),
  },
  {
    titulo: "Disponibilidade e responsabilidade",
    corpo: (
      <p>
        Por ser um teste, o serviço pode ter interrupções e mudanças. Fazemos o
        possível para mantê-lo no ar e proteger seus dados, mas não respondemos
        por resultados de vendas ou de alcance dos vídeos.
      </p>
    ),
  },
  {
    titulo: "Encerramento e exportação",
    corpo: (
      <p>
        Você pode encerrar a sua conta quando quiser e pedir uma cópia dos seus
        dados antes. Podemos encerrar o acesso em caso de violação destes
        termos, com aviso prévio sempre que possível.
      </p>
    ),
  },
  {
    titulo: "Mudanças nestes termos",
    corpo: (
      <p>
        Se estes termos mudarem, avisamos por e-mail antes de a mudança valer.
      </p>
    ),
  },
  {
    titulo: "Lei e foro",
    corpo: (
      <p>
        Estes termos seguem a lei brasileira. Fica eleito o foro da comarca de
        Itaguaí, RJ, sem prejuízo do seu direito de usar o foro do seu
        domicílio.
      </p>
    ),
  },
];

export default function Termos() {
  return (
    <TextoLegal
      titulo="Termos de uso"
      atualizadoEm="30 de novembro de 2026"
      secoes={SECOES}
    />
  );
}
