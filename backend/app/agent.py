import os

from agno.agent import Agent
from agno.db.sqlite import SqliteDb
from agno.models.openrouter import OpenRouter
from agno.tools.file import FileTools
from agno.tools.websearch import WebSearchTools
from agno.skills import Skills, LocalSkills
from agno.tools.reasoning import ReasoningTools
from agno.learn import LearningMachine, SessionContextConfig
from agno.tools.memory import MemoryTools

from app.config import AppConfig
from pathlib import Path

skills_dir = Path(__file__).parent / "skills"


def create_agent(config: AppConfig) -> Agent:
    os.environ["OPENROUTER_API_KEY"] = config.openrouter_api_key

    db = SqliteDb(db_file=config.database_path)
    model = OpenRouter(
        id=config.openrouter_model
    )

    memory_tools = MemoryTools(
        db=db,
    )

    return Agent(
        name="Assistant",
        model=model,
        db=db,
        tools=[
            ReasoningTools(add_instructions=True, add_few_shot=True,),
            memory_tools,
            FileTools(
                base_dir=config.workspace_directory,
                all=True
            )
        ],
        skills=Skills(
            loaders=[LocalSkills(str(skills_dir))],
        ),
        instructions=config.agent_prompt,
        add_history_to_context=True,
        num_history_runs=5,
        add_datetime_to_context=True,
        enable_session_summaries=True,
        update_memory_on_run=True,
        markdown=True,
        learning=LearningMachine(
            entity_memory=True,
            session_context=SessionContextConfig(enable_planning=True),
        ),
        retries=3,
        delay_between_retries=1,
        exponential_backoff=True,
    )
