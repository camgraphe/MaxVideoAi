import Image from 'next/image';
import { ArrowUpRight, Play } from 'lucide-react';
import type { GuideProps } from './copy';
export function Credits({ copy, hub = false }: Pick<GuideProps, 'copy'> & { hub?: boolean }) {
  const bill = hub ? copy.hubWallet : copy.wallet;
  return (
    <section id="credits" className="zone">
      <div className="pagewidth">
        <div className="credit-guide">
          <div>
            <h2>
              {bill.title}
              {hub && <em>{copy.hubWallet.emphasis}</em>}
            </h2>
            <p>{bill.notice}</p>
            <p>{bill.return}</p>
            <div className="pair-acts">
              <a className="install" href={bill.billing} target="_blank" rel="noopener">
                {bill.add}
                <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
              </a>
              <a className="textlink" href={bill.pricing} target="_blank" rel="noopener">
                {bill.pricingLabel}
                <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
              </a>
            </div>
            {hub && (
              <div className="pair-acts">
                <a className="textlink" href={copy.hubWallet.signin} target="_blank" rel="noopener">
                  {copy.hubWallet.login}
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </a>
                <a className="textlink" href={copy.hubWallet.signup} target="_blank" rel="noopener">
                  {copy.hubWallet.register}
                  <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
                </a>
              </div>
            )}
          </div>
          <div className="cost-example">
            <p>{bill.story}</p>
            <div className="cost-statement">
              <button className="play-poster" data-single="" aria-label={bill.play}>
                <span className="posterPic">
                  <Image
                    sizes="(max-width: 740px) 92vw, 54vw"
                    loading="lazy"
                    decoding="async"
                    width="640"
                    height="360"
                    alt=""
                    aria-hidden="true"
                    src="/media/mcp/showcase/demo-cloth.jpg"
                  />
                  <i>
                    <Play aria-hidden="true" size={24} strokeWidth={1.65} fill="currentColor" />
                  </i>
                  <time>0:04</time>
                </span>
              </button>
              <dl>
                <div>
                  <dt>{bill.credit}</dt>
                  <dd>{bill.topUp}</dd>
                </div>
                <div>
                  <dt>{bill.shot}</dt>
                  <dd>{bill.price}</dd>
                </div>
                <div>
                  <dt>{bill.balance}</dt>
                  <dd>{bill.remainder}</dd>
                </div>
              </dl>
            </div>
            <small>{bill.note}</small>
            {hub && (
              <button className="textlink" data-estimate="">
                {copy.hubWallet.compare}
                <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.65} />
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
