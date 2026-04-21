from agno.os import AgentOS
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware


from app.agent import create_agent
from app.config import load_config
from agno.db.sqlite import SqliteDb


def create_app():
    config = load_config()    
    agent = create_agent(config)

    base_app = FastAPI(title="My Custom App")

    agent_os = AgentOS(agents=[agent], base_app=base_app, db=SqliteDb(db_file=config.database_path))
    agent_os_app = agent_os.get_app()

    agent_os_app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"], 
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    return agent_os, agent_os_app

agent_os, app = create_app()
