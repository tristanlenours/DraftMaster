"""Journal local des échanges avec les assistants : ce qui est parti, ce qui est revenu. Rien n’est envoyé d’ici."""
import os,time
from assistants import Quick
from pathlib import Path

FOLDER=Path(os.environ['LOCALAPPDATA'])/'Lumen-MTGA'/'echanges'
KEPT=300

def record(provider,question,history,context,image,answer,seconds,failed=False,folder=None):
    """Un fichier lisible par échange, avec la capture à côté. Une erreur de disque ne gêne jamais la réponse."""
    folder=folder or FOLDER
    if not folder:return None
    try:
        folder.mkdir(parents=True,exist_ok=True)
        base=folder/(time.strftime('%Y-%m-%d_%H%M%S')+f'-{time.time_ns()//1000000%1000:03d}-{provider}')
        if image:base.with_suffix('.png').write_bytes(image)
        past='\n\n'.join(f'- Question : {q}\n- Réponse : {a}' for q,a in history) or 'Aucun.'
        path=base.with_suffix('.md')
        path.write_text(f"""# {time.strftime('%d/%m/%Y %H:%M:%S')} · {provider}

- État : {'échec' if failed else 'réponse reçue'} en {seconds:.1f} s{', sans réflexion car le modèle tardait' if isinstance(answer,Quick) else ''}
- Contexte : {len(context)} caractères
- Capture : {base.name+'.png' if image else 'aucune'}

## Question

{question}

## Réponse

{answer}

## Échanges précédents envoyés

{past}

## Contexte envoyé

```text
{context}
```
""",encoding='utf8')
        for old in sorted(folder.glob('*.md'))[:-KEPT]:
            old.with_suffix('.png').unlink(missing_ok=True)
            old.unlink()
        return path
    except OSError:return None
