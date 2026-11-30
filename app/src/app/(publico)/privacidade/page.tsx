import type { Metadata } from "next";
import { TextoLegal, type SecaoLegal } from "../_componentes/TextoLegal";

export const metadata: Metadata = {
  title: "Política de privacidade",
  description: "Como o Creator Staffy trata os seus dados, conforme a LGPD.",
};

const EMAIL = "contato@creatorstaffy.com.br";
const Email = () => <a href={`mailto:${EMAIL}`}>{EMAIL}</a>;

const SECOES: SecaoLegal[] = [
  {
    titulo: "Quem somos",
    corpo: (
      <p>
        O Creator Staffy é um serviço da Miranda Labs, CNPJ 60.991.097/0001-73,
        que é a controladora dos dados pessoais tratados aqui. Para qualquer
        assunto sobre privacidade, escreva para <Email />.
      </p>
    ),
  },
  {
    titulo: "Que dados tratamos",
    corpo: (
      <ul>
        <li>O e-mail que você usa para entrar.</li>
        <li>
          Os vídeos que você envia (brutos) e os vídeos finais gerados a partir
          deles.
        </li>
        <li>Roteiros, textos sugeridos e o histórico das suas edições.</li>
        <li>
          Métricas dos seus vídeos e GMV, somente se você conectar a sua conta
          TikTok, e apenas para leitura. Nesse caso, guardamos também a
          autorização de acesso que o TikTok fornece, para ler esses dados.
        </li>
        <li>
          Registros de acesso (endereço IP, data e hora), como exige o Marco
          Civil da Internet.
        </li>
        <li>As mensagens que você manda para o nosso e-mail de contato.</li>
      </ul>
    ),
  },
  {
    titulo: "Para que usamos",
    corpo: (
      <p>
        Usamos esses dados só para prestar o serviço: montar roteiros, editar e
        multiplicar seus vídeos, gerar textos e aprender o seu estilo a partir
        das suas edições. A base legal é a execução do contrato com você e, para
        a conexão com o TikTok, o seu consentimento.
      </p>
    ),
  },
  {
    titulo: "Com quem compartilhamos",
    corpo: (
      <>
        <p>
          Contamos com fornecedores que tratam dados em nosso nome (operadores):
          Supabase (banco de dados e login), Cloudflare (armazenamento dos
          vídeos, DNS e encaminhamento do e-mail de contato), Vercel (hospedagem
          do site), Modal (processamento dos vídeos na nuvem), Anthropic
          (geração de textos e decisões de edição por IA) e Resend (envio dos
          e-mails de acesso). O TikTok só recebe ou envia dados quando você
          autoriza a conexão.
        </p>
        <p>
          Alguns desses fornecedores processam dados fora do Brasil. Essa
          transferência internacional acontece para prestar o serviço e segue as
          garantias contratuais dos fornecedores. Não vendemos seus dados.
        </p>
      </>
    ),
  },
  {
    titulo: "Por quanto tempo guardamos",
    corpo: (
      <ul>
        <li>Vídeos brutos: 30 dias depois do envio.</li>
        <li>
          Vídeos finais: 30 dias depois de baixados, ou 90 dias depois de
          prontos, o que vier antes.
        </li>
        <li>
          Registros de acesso: 6 meses, como exige o art. 15 do Marco Civil da
          Internet.
        </li>
        <li>Conta, roteiros e textos: enquanto a sua conta existir.</li>
        <li>Você pode pedir a exclusão a qualquer momento.</li>
      </ul>
    ),
  },
  {
    titulo: "Como protegemos",
    corpo: (
      <p>
        Cada creator só acessa os próprios dados, com regras aplicadas no
        próprio banco. As chaves de acesso aos fornecedores ficam só no
        servidor, e todas as conexões são cifradas.
      </p>
    ),
  },
  {
    titulo: "Seus direitos",
    corpo: (
      <p>
        Pelo art. 18 da LGPD, você pode pedir acesso aos seus dados, correção,
        exclusão, portabilidade, informação sobre com quem eles foram
        compartilhados e revogar o consentimento. Basta escrever para <Email />.
        Respondemos em até 15 dias. Você também pode reclamar à Autoridade
        Nacional de Proteção de Dados (ANPD).
      </p>
    ),
  },
  {
    titulo: "Cookies",
    corpo: (
      <p>
        Usamos só o cookie de sessão do login. Não usamos cookies de
        rastreamento nem de publicidade.
      </p>
    ),
  },
  {
    titulo: "Inteligência artificial",
    corpo: (
      <p>
        Os textos sugeridos são gerados por IA e você sempre pode editá-los
        antes de usar. Conforme os termos dos fornecedores, seus dados não são
        usados para treinar modelos de terceiros.
      </p>
    ),
  },
  {
    titulo: "Menores de idade",
    corpo: <p>O Creator Staffy é para maiores de 18 anos.</p>,
  },
  {
    titulo: "Mudanças nesta política",
    corpo: (
      <p>
        Se esta política mudar, avisamos por e-mail antes de a mudança valer e
        atualizamos a data no topo desta página.
      </p>
    ),
  },
];

export default function Privacidade() {
  return (
    <TextoLegal
      titulo="Política de privacidade"
      atualizadoEm="30 de novembro de 2026"
      secoes={SECOES}
    />
  );
}
