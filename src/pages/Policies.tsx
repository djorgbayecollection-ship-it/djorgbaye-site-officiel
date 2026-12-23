import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ShieldCheck, ScrollText, RefreshCcw } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

type Section = 'privacy' | 'terms' | 'returns';

type LocalizedText = { fr: string; en: string; ar: string };

type Block = { heading: LocalizedText; body: LocalizedText[] };

const SECTIONS: Record<
  Section,
  { title: LocalizedText; icon: typeof ShieldCheck; blocks: Block[] }
> = {
  privacy: {
    title: {
      fr: 'Politique de confidentialité',
      en: 'Privacy Policy',
      ar: 'سياسة الخصوصية',
    },
    icon: ShieldCheck,
    blocks: [
      {
        heading: {
          fr: 'Données collectées',
          en: 'What we collect',
          ar: 'ما نجمعه من بيانات',
        },
        body: [
          {
            fr: 'Lorsque vous créez un compte ou passez commande sur DJOR-GBAYE, nous recueillons votre nom, votre adresse e-mail, votre numéro de téléphone et les détails de votre commande. Nous ne collectons que les données nécessaires au fonctionnement de la boutique.',
            en: 'When you create an account or place an order on DJOR-GBAYE, we collect your name, email address, phone number and order details. We do not collect any data beyond what is needed to run the store.',
            ar: 'عند إنشاء حساب أو إتمام طلب في دجور غباي، نجمع الاسم والبريد الإلكتروني ورقم الجوال وتفاصيل الطلب فقط. لا نجمع أي بيانات تتجاوز ما يلزم لتشغيل المتجر.',
          },
        ],
      },
      {
        heading: {
          fr: 'Utilisation de vos données',
          en: 'How we use your data',
          ar: 'كيف نستخدم بياناتك',
        },
        body: [
          {
            fr: 'Vos informations servent à créer et sécuriser votre compte, traiter vos commandes, envoyer les liens de réinitialisation de mot de passe demandés et améliorer l’expérience d’achat. Nous ne vendons jamais vos données personnelles.',
            en: 'To create and secure your account, process orders, send password-reset emails you request, and improve the browsing experience. We never sell your data to anyone.',
            ar: 'لإنشاء حسابك وتأمينه، ومعالجة الطلبات، وإرسال رسائل استعادة كلمة المرور عند طلبك، وتحسين تجربة التصفح. نحن لا نبيع بياناتك لأي جهة إطلاقًا.',
          },
        ],
      },
      {
        heading: {
          fr: 'Modèles 3D et navigation',
          en: '3D models and browsing',
          ar: 'المجسّمات ثلاثية الأبعاد والتصفح',
        },
        body: [
          {
            fr: 'Les aperçus et modèles 3D sont servis depuis nos propres serveurs. Leur consultation ne partage pas les données de votre appareil avec des tiers.',
            en: 'All 3D product models are served from our own servers. Viewing them does not share your device information with third parties.',
            ar: 'جميع المجسّمات ثلاثية الأبعاد تُقدَّم من سيرفراتنا الخاصة، ومشاهدتها لا تشارك أي معلومات عن جهازك مع أطراف خارجية.',
          },
        ],
      },
      {
        heading: {
          fr: 'Partage et sécurité',
          en: 'Data sharing',
          ar: 'مشاركة البيانات',
        },
        body: [
          {
            fr: 'Nous partageons uniquement les informations indispensables avec les prestataires techniques nécessaires à l’exploitation de la plateforme. Votre mot de passe est stocké sous forme chiffrée/hachée.',
            en: 'We share data only with the service providers required to operate the store (such as the email delivery service), and only the minimum they need. Your password is stored encrypted and is never readable by anyone.',
            ar: 'لا نشارك بياناتك إلا مع مقدّمي الخدمة اللازمين لتشغيل المتجر، وبالحد الأدنى الذي يحتاجونه فقط. كلمة المرور مخزّنة بصيغة مشفّرة.',
          },
        ],
      },
      {
        heading: {
          fr: 'Vos droits',
          en: 'Your rights',
          ar: 'حقوقك',
        },
        body: [
          {
            fr: 'Vous pouvez modifier vos informations à tout moment depuis votre page profil ou demander l’accès ou la suppression de votre compte via les canaux officiels DJOR-GBAYE.',
            en: 'You can update your information anytime from your profile page, and you can request a copy of your data or its deletion by contacting us through the channels announced in the store.',
            ar: 'يمكنك تحديث معلوماتك في أي وقت من صفحة ملفك الشخصي، ويمكنك طلب نسخة من بياناتك أو حذفها عبر التواصل معنا من خلال الوسائل المعلنة في المتجر.',
          },
        ],
      },
      {
        heading: {
          fr: 'Mises à jour de la politique',
          en: 'Policy updates',
          ar: 'تحديث السياسة',
        },
        body: [
          {
            fr: 'Toute mise à jour de cette politique sera publiée sur cette page avec une nouvelle date d’effet.',
            en: 'If this policy changes, we will publish the new version on this page with an updated date. Significant changes will be announced inside the store.',
            ar: 'إذا تغيّرت هذه السياسة سننشر النسخة الجديدة في هذه الصفحة مع تحديث التاريخ.',
          },
        ],
      },
    ],
  },
  terms: {
    title: {
      fr: 'Conditions générales d’utilisation',
      en: 'Terms & Conditions',
      ar: 'الشروط والأحكام',
    },
    icon: ScrollText,
    blocks: [
      {
        heading: {
          fr: 'Utilisation de la boutique',
          en: 'Using the store',
          ar: 'استخدام المتجر',
        },
        body: [
          {
            fr: 'En utilisant DJOR-GBAYE, vous acceptez les présentes conditions. Vous êtes responsable de la confidentialité de vos identifiants et de l’exactitude des informations fournies lors de vos commandes.',
            en: 'By using DJOR-GBAYE you agree to these terms. You are responsible for keeping your account credentials safe and for the accuracy of the information you provide.',
            ar: 'باستخدامك دجور غباي فإنك توافق على هذه الشروط. أنت مسؤول عن الحفاظ على بيانات دخولك وعن دقة المعلومات التي تقدّمها.',
          },
        ],
      },
      {
        heading: {
          fr: 'Produits, prix et disponibilité',
          en: 'Products and prices',
          ar: 'المنتجات والأسعار',
        },
        body: [
          {
            fr: 'Les articles (chaussettes, t-shirts, casquettes et accessoires), leurs prix en Franc CFA (XOF) et leur disponibilité sont publiés depuis notre back-office. En cas d’erreur manifeste d’affichage ou de rupture de stock, nous vous informerons avant validation définitive.',
            en: 'Products (socks, T-shirts, caps and accessories), XOF prices and stock availability are managed through our backend. If a pricing or availability error occurs, we will contact you before fulfilling the order.',
            ar: 'تُدار المنتجات والأسعار بالفرنك الأفريقي والتوفر عبر لوحة الإدارة. وفي حال وجود خطأ في السعر أو التوفر سنتواصل معك قبل تنفيذ الطلب.',
          },
        ],
      },
      {
        heading: {
          fr: 'Commandes et livraison',
          en: 'Orders',
          ar: 'الطلبات',
        },
        body: [
          {
            fr: 'Une commande est confirmée après validation de notre équipe. Toute commande qui ne peut être honorée sera annulée et les sommes éventuellement versées vous seront remboursées.',
            en: 'An order is confirmed after you receive our confirmation. You may cancel an order before it ships by contacting us. Orders that cannot be fulfilled will be fully cancelled with any paid amounts returned.',
            ar: 'يُعتمد الطلب بعد وصول التأكيد مننا. يمكنك إلغاء الطلب قبل شحنه عبر التواصل معنا، والطلبات التي يتعذر تنفيذها تُلغى بالكامل.',
          },
        ],
      },
      {
        heading: {
          fr: 'Propriété intellectuelle',
          en: 'Intellectual property',
          ar: 'الملكية الفكرية',
        },
        body: [
          {
            fr: 'La marque DJOR-GBAYE, son identité visuelle, ses visuels produits et ses contenus appartiennent à DJOR-GBAYE ou à leurs ayants droit et ne peuvent être reproduits sans autorisation.',
            en: 'The DJOR-GBAYE brand name, design, 3D models and product images are the property of DJOR-GBAYE or their respective owners, and may not be copied or reused commercially without permission.',
            ar: 'اسم دجور غباي وتصميمه ومجسّماته وصور منتجاته ملك لدجور غباي أو لأصحابها، ولا يجوز نسخها أو إعادة استخدامها تجاريًا دون إذن.',
          },
        ],
      },
      {
        heading: {
          fr: 'Responsabilité',
          en: 'Liability',
          ar: 'المسؤولية',
        },
        body: [
          {
            fr: 'DJOR-GBAYE ne saurait être tenu responsable des dommages indirects liés à l’utilisation du site, sans préjudice des droits légaux impératifs applicables.',
            en: 'DJOR-GBAYE is not liable for indirect damages arising from use of the store. Nothing in these terms limits your statutory consumer rights under applicable laws.',
            ar: 'لا تتحمل دجور غباي مسؤولية الأضرار غير المباشرة الناتجة عن استخدام المتجر، دون الإخلال بحقوق المستهلك المقررة نظامًا.',
          },
        ],
      },
      {
        heading: {
          fr: 'Droit applicable',
          en: 'Applicable law',
          ar: 'القانون المعمول به',
        },
        body: [
          {
            fr: 'Les présentes conditions sont régies par les lois et réglementations en vigueur en République de Côte d’Ivoire.',
            en: 'These terms are governed by the laws and consumer-protection regulations applicable in the Republic of Côte d’Ivoire.',
            ar: 'تخضع هذه الشروط للأنظمة ولوائح حماية المستهلك المعمول بها في جمهورية كوت ديفوار.',
          },
        ],
      },
    ],
  },
  returns: {
    title: {
      fr: 'Politique de retour et d’échange',
      en: 'Returns & Exchange',
      ar: 'سياسة الاستبدال والإرجاع',
    },
    icon: RefreshCcw,
    blocks: [
      {
        heading: {
          fr: 'Délai de retour ou d’échange',
          en: 'Return window',
          ar: 'مدة الإرجاع',
        },
        body: [
          {
            fr: 'Vous pouvez demander un échange (notamment de taille) ou un retour dans un délai de 7 jours après réception, à condition que l’article n’ait pas été porté ou lavé, qu’il soit dans son état d’origine et muni de ses étiquettes/emballages.',
            en: 'You may request a return or exchange within 7 days of receiving the order, provided the product is unworn, unwashed, in its original packaging, and complete with tags and accessories.',
            ar: 'يمكنك طلب الإرجاع أو الاستبدال خلال 7 أيام من استلام الطلب، بشرط أن يكون المنتج غير مستخدم وبحالته الأصلية ومكتمل الملحقات.',
          },
        ],
      },
      {
        heading: {
          fr: 'Article défectueux ou non conforme',
          en: 'Defective on arrival',
          ar: 'المنتج المعيب عند الاستلام',
        },
        body: [
          {
            fr: 'Si un article arrive endommagé ou non conforme à votre commande, contactez-nous rapidement afin que nous procédions à son remplacement ou au traitement de votre demande.',
            en: 'If the product arrives damaged or does not match the description, contact us immediately and we will replace it at our expense — you will not pay any return shipping.',
            ar: 'إذا وصل المنتج تالفًا أو غير مطابق للوصف، تواصل معنا فورًا وسنستبدله على نفقتنا.',
          },
        ],
      },
      {
        heading: {
          fr: 'Articles exclus du retour',
          en: 'What cannot be returned',
          ar: 'ما لا يقبل الإرجاع',
        },
        body: [
          {
            fr: 'Les articles portés, lavés, tachés ou endommagés par un mauvais usage, ainsi que les articles signalés comme non retournables ne peuvent pas être repris.',
            en: 'Products damaged by misuse, worn or washed items, missing original packaging, and items explicitly marked as non-returnable on their product page.',
            ar: 'المنتجات التالفة بسبب سوء الاستخدام أو المستعملة أو التي نقصت ملحقاتها أو غلافها الأصلي.',
          },
        ],
      },
      {
        heading: {
          fr: 'Procédure de demande',
          en: 'How to request',
          ar: 'كيف تطلب الإرجاع',
        },
        body: [
          {
            fr: 'Contactez notre service client avec votre numéro de commande et le motif souhaité (échange ou retour) afin d’organiser la prise en charge.',
            en: 'Contact us through the channels announced in the store with your order number and the reason for the return. We will confirm the request and arrange the pickup or drop-off.',
            ar: 'تواصل معنا عبر الوسائل المعلنة في المتجر مع ذكر رقم الطلب وسبب الإرجاع لتأكيد الطلب وترتيب الاستلام.',
          },
        ],
      },
      {
        heading: {
          fr: 'Remboursements',
          en: 'Refunds',
          ar: 'استرداد المبالغ',
        },
        body: [
          {
            fr: 'Après vérification de l’article retourné, le remboursement est effectué selon le mode convenu dans un délai de 7 à 14 jours ouvrés.',
            en: 'Once the returned product passes inspection, the amount is refunded to the original payment method within 7–14 business days. Original shipping fees are non-refundable unless the return was our fault.',
            ar: 'بعد فحص المنتج المُرجَع واعتماده، تُعاد المبالغ خلال 7 إلى 14 يوم عمل.',
          },
        ],
      },
    ],
  },
};

const TABS: {
  id: Section;
  labelKey: 'privacyPolicy' | 'termsOfService' | 'returnPolicy';
}[] = [
  { id: 'privacy', labelKey: 'privacyPolicy' },
  { id: 'terms', labelKey: 'termsOfService' },
  { id: 'returns', labelKey: 'returnPolicy' },
];

function isSection(value: string | undefined): value is Section {
  return value === 'privacy' || value === 'terms' || value === 'returns';
}

export function Policies() {
  const { t, language } = useAppStore();
  const { section } = useParams<{ section?: string }>();
  const active: Section = isSection(section) ? section : 'privacy';
  const data = SECTIONS[active];

  const pick = (v: LocalizedText) => {
    if (language === 'ar') return v.ar;
    if (language === 'en') return v.en;
    return v.fr;
  };

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [active]);

  const Icon = data.icon;

  return (
    <div className="container mx-auto px-4 py-10 bg-cream min-h-screen">
      <h1 className="text-2xl md:text-3xl font-black text-gray-900 mb-2">
        {t('policiesTitle')}
      </h1>
      <p className="text-xs text-gray-400 mb-6">{t('policiesLastUpdated')}</p>

      <div className="flex flex-wrap gap-2 mb-8">
        {TABS.map((tab) => (
          <Link
            key={tab.id}
            to={`/policies/${tab.id}`}
            className={`px-4 py-2 rounded-full text-sm font-bold transition-colors ${
              tab.id === active
                ? 'bg-orange-600 text-white'
                : 'bg-white text-gray-600 border border-gray-200 hover:border-orange-300 hover:text-orange-600'
            }`}
          >
            {t(tab.labelKey)}
          </Link>
        ))}
      </div>

      <div className="bg-white rounded-3xl border border-gray-100 p-6 md:p-10 max-w-3xl shadow-sm">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-12 h-12 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center">
            <Icon className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-black text-gray-900">{pick(data.title)}</h2>
        </div>

        <div className="space-y-8">
          {data.blocks.map((block, i) => (
            <section key={i}>
              <h3 className="font-bold text-gray-900 mb-2">{pick(block.heading)}</h3>
              {block.body.map((p, j) => (
                <p
                  key={j}
                  className="text-sm md:text-base text-gray-600 leading-relaxed mb-2"
                >
                  {pick(p)}
                </p>
              ))}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}